use std::sync::Arc;

use axum::{
    Json,
    extract::{Path, Query, State, rejection::JsonRejection},
    http::StatusCode,
};
use elements::secp256k1_zkp::{XOnlyPublicKey, schnorr};
use private_lending_core::{DirectoryAction, LenderTerms, verify_directory_action};
use serde::Deserialize;
use utoipa::IntoParams;

use crate::api::openapi::ErrorResponse;
use crate::api::params::deserialize_optional_u64;
use crate::api::{ApiError, AppState};

use super::db::EntryPut;
use super::dto::{
    DeleteDirectoryEntry, DirectoryChallenge, DirectoryEntry, DirectoryList, DirectoryLookup,
    PutDirectoryEntry,
};

const DEFAULT_DIRECTORY_LIMIT: u64 = 50;
const MAX_DIRECTORY_LIMIT: u64 = 100;
const MAX_NAME_CHARS: usize = 64;

/// The characters a display name may not contain, because they reorder or hide what the name
/// shows: the bidi embeddings and overrides (U+202A to U+202E; U+202E shows "evil" as "live"), the
/// bidi isolates (U+2066 to U+2069), and the zero-width space, the word joiner and the zero-width
/// no-break space (U+200B, U+2060, U+FEFF). The zero-width non-joiner and joiner (U+200C, U+200D)
/// are allowed: Persian and emoji sequences need them. The web app refuses the same list and
/// removes it from the names it shows (`REFUSED_NAME_CODE_POINTS` in
/// web/src/areas/lend/displayName.ts).
const REFUSED_NAME_CHARS: [char; 12] = [
    '\u{200B}', '\u{202A}', '\u{202B}', '\u{202C}', '\u{202D}', '\u{202E}', '\u{2060}', '\u{2066}',
    '\u{2067}', '\u{2068}', '\u{2069}', '\u{FEFF}',
];

#[derive(Debug, Default, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct DirectoryQuery {
    /// Maximum records to return (default 50, max 100; larger values are rejected).
    #[serde(default, deserialize_with = "deserialize_optional_u64")]
    pub limit: Option<u64>,
    #[serde(default, deserialize_with = "deserialize_optional_u64")]
    pub offset: Option<u64>,
}

fn parse_pubkey(pubkey: &str) -> Result<(XOnlyPublicKey, Vec<u8>), ApiError> {
    let invalid = || ApiError::BadRequest("Invalid pubkey".to_string());
    let bytes = hex::decode(pubkey).map_err(|_| invalid())?;
    let key = XOnlyPublicKey::from_slice(&bytes).map_err(|_| invalid())?;
    Ok((key, bytes))
}

fn parse_challenge(challenge: &str) -> Result<[u8; 32], ApiError> {
    hex::decode(challenge)
        .ok()
        .and_then(|bytes| <[u8; 32]>::try_from(bytes).ok())
        .ok_or_else(|| ApiError::BadRequest("Invalid challenge".to_string()))
}

fn parse_signature(signature: &str) -> Result<schnorr::Signature, ApiError> {
    hex::decode(signature)
        .ok()
        .and_then(|bytes| schnorr::Signature::from_slice(&bytes).ok())
        .ok_or_else(|| ApiError::BadRequest("Invalid signature encoding".to_string()))
}

fn validate_display_name(name: &str) -> Result<(), ApiError> {
    let chars = name.chars().count();
    if chars == 0 || chars > MAX_NAME_CHARS {
        return Err(ApiError::BadRequest(format!(
            "display_name must be 1 to {MAX_NAME_CHARS} characters"
        )));
    }
    if name.trim() != name {
        return Err(ApiError::BadRequest(
            "display_name must not have leading or trailing whitespace".to_string(),
        ));
    }
    if name.chars().any(char::is_control) {
        return Err(ApiError::BadRequest(
            "display_name must not contain control characters".to_string(),
        ));
    }
    if name.chars().any(|c| REFUSED_NAME_CHARS.contains(&c)) {
        return Err(ApiError::BadRequest(
            "display_name must not contain direction-changing or invisible characters: U+200B, \
             U+202A to U+202E, U+2060, U+2066 to U+2069 or U+FEFF"
                .to_string(),
        ));
    }
    Ok(())
}

/// Checks the signature over the action, the challenge, the name and the terms. A put carries a
/// name and terms, a delete an empty name and none.
fn check_signature(
    key: &XOnlyPublicKey,
    action: DirectoryAction,
    challenge: &[u8; 32],
    display_name: &str,
    terms: Option<&LenderTerms>,
    signature: &schnorr::Signature,
) -> Result<(), ApiError> {
    if verify_directory_action(key, action, challenge, display_name, terms, signature) {
        Ok(())
    } else {
        Err(ApiError::Unauthorized("invalid signature".to_string()))
    }
}

fn challenge_rejected() -> ApiError {
    ApiError::Unauthorized("unknown, used or expired challenge".to_string())
}

#[utoipa::path(
    post,
    path = "/private/directory/challenges",
    tag = "directory",
    operation_id = "issue_directory_challenge",
    responses(
        (status = 200, description = "A single-use challenge valid for 300 seconds", body = DirectoryChallenge),
        (status = 500, description = "Internal server error", body = ErrorResponse),
    )
)]
#[tracing::instrument(name = "Issuing directory challenge", skip(state))]
pub async fn issue_challenge(
    State(state): State<Arc<AppState>>,
) -> Result<Json<DirectoryChallenge>, ApiError> {
    Ok(Json(super::db::issue_challenge(&state.db).await?))
}

#[utoipa::path(
    get,
    path = "/private/directory",
    tag = "directory",
    operation_id = "list_directory_entries",
    params(DirectoryQuery),
    responses(
        (status = 200, description = "Directory entries with terms, ordered by display name", body = DirectoryList),
        (status = 400, description = "Invalid query parameters", body = ErrorResponse),
        (status = 500, description = "Internal server error", body = ErrorResponse),
    )
)]
#[tracing::instrument(name = "Listing directory", skip(state, query))]
pub async fn list_entries(
    State(state): State<Arc<AppState>>,
    Query(query): Query<DirectoryQuery>,
) -> Result<Json<DirectoryList>, ApiError> {
    let limit = query.limit.unwrap_or(DEFAULT_DIRECTORY_LIMIT);
    if limit > MAX_DIRECTORY_LIMIT {
        return Err(ApiError::BadRequest(format!(
            "limit must not exceed {MAX_DIRECTORY_LIMIT}"
        )));
    }
    let list = super::db::list_entries(&state.db, limit, query.offset.unwrap_or(0)).await?;
    Ok(Json(list))
}

#[utoipa::path(
    get,
    path = "/private/directory/{pubkey}",
    tag = "directory",
    operation_id = "get_directory_entry",
    params(("pubkey" = String, Path, description = "X-only lending key, 32 bytes, hex")),
    responses(
        (status = 200, description = "The directory entry, with or without terms", body = DirectoryEntry),
        (status = 400, description = "Malformed pubkey", body = ErrorResponse),
        (status = 404, description = "No such entry", body = ErrorResponse),
        (status = 500, description = "Internal server error", body = ErrorResponse),
    )
)]
#[tracing::instrument(name = "Fetching directory entry", skip(state))]
pub async fn get_entry(
    State(state): State<Arc<AppState>>,
    Path(pubkey): Path<String>,
) -> Result<Json<DirectoryEntry>, ApiError> {
    let (_, bytes) = parse_pubkey(&pubkey)?;
    super::db::fetch_entry(&state.db, &bytes)
        .await?
        .map(Json)
        .ok_or_else(|| ApiError::NotFound(pubkey))
}

#[utoipa::path(
    get,
    path = "/private/directory/lookup/{pubkey}",
    tag = "directory",
    operation_id = "lookup_directory_entry",
    params(("pubkey" = String, Path, description = "X-only lending key, 32 bytes, hex")),
    responses(
        (status = 200, description = "The directory entry, with or without terms, or `null` when the key has none", body = DirectoryLookup),
        (status = 400, description = "Malformed pubkey", body = ErrorResponse),
        (status = 500, description = "Internal server error", body = ErrorResponse),
    )
)]
#[tracing::instrument(name = "Looking up directory entry", skip(state))]
pub async fn lookup_entry(
    State(state): State<Arc<AppState>>,
    Path(pubkey): Path<String>,
) -> Result<Json<DirectoryLookup>, ApiError> {
    let (_, bytes) = parse_pubkey(&pubkey)?;
    let entry = super::db::fetch_entry(&state.db, &bytes).await?;
    Ok(Json(DirectoryLookup { entry }))
}

#[utoipa::path(
    put,
    path = "/private/directory/{pubkey}",
    tag = "directory",
    operation_id = "put_directory_entry",
    params(("pubkey" = String, Path, description = "X-only lending key, 32 bytes, hex")),
    request_body = PutDirectoryEntry,
    responses(
        (status = 200, description = "The created or updated entry", body = DirectoryEntry),
        (status = 400, description = "Malformed request", body = ErrorResponse),
        (status = 401, description = "Invalid signature, or unknown, used or expired challenge", body = ErrorResponse),
        (status = 422, description = "Missing, malformed or invalid terms, or an unknown field", body = ErrorResponse),
        (status = 500, description = "Internal server error", body = ErrorResponse),
    )
)]
#[tracing::instrument(name = "Putting directory entry", skip(state, body))]
pub async fn put_entry(
    State(state): State<Arc<AppState>>,
    Path(pubkey): Path<String>,
    body: Result<Json<PutDirectoryEntry>, JsonRejection>,
) -> Result<Json<DirectoryEntry>, ApiError> {
    let Json(body) = body?;
    let (key, bytes) = parse_pubkey(&pubkey)?;
    let challenge = parse_challenge(&body.challenge)?;
    let signature = parse_signature(&body.signature)?;
    validate_display_name(&body.display_name)?;
    let terms = body.terms.to_terms().map_err(ApiError::Unprocessable)?;
    check_signature(
        &key,
        DirectoryAction::Put,
        &challenge,
        &body.display_name,
        Some(&terms),
        &signature,
    )?;

    let mut tx = state.db.begin().await?;
    if !super::db::consume_challenge(&mut tx, &challenge).await? {
        return Err(challenge_rejected());
    }
    let put = EntryPut {
        display_name: &body.display_name,
        terms: &terms.encode(),
        signed_challenge: &challenge,
        signature: signature.as_ref(),
    };
    let entry = super::db::upsert_entry(&mut tx, &bytes, put).await?;
    tx.commit().await?;
    Ok(Json(entry))
}

#[utoipa::path(
    delete,
    path = "/private/directory/{pubkey}",
    tag = "directory",
    operation_id = "delete_directory_entry",
    params(("pubkey" = String, Path, description = "X-only lending key, 32 bytes, hex")),
    request_body = DeleteDirectoryEntry,
    responses(
        (status = 204, description = "Entry deleted"),
        (status = 400, description = "Malformed request", body = ErrorResponse),
        (status = 401, description = "Invalid signature, or unknown, used or expired challenge", body = ErrorResponse),
        (status = 404, description = "No such entry", body = ErrorResponse),
        (status = 422, description = "A missing or unknown field, such as terms", body = ErrorResponse),
        (status = 500, description = "Internal server error", body = ErrorResponse),
    )
)]
#[tracing::instrument(name = "Deleting directory entry", skip(state, body))]
pub async fn delete_entry(
    State(state): State<Arc<AppState>>,
    Path(pubkey): Path<String>,
    body: Result<Json<DeleteDirectoryEntry>, JsonRejection>,
) -> Result<StatusCode, ApiError> {
    let Json(body) = body?;
    let (key, bytes) = parse_pubkey(&pubkey)?;
    let challenge = parse_challenge(&body.challenge)?;
    let signature = parse_signature(&body.signature)?;
    check_signature(
        &key,
        DirectoryAction::Delete,
        &challenge,
        "",
        None,
        &signature,
    )?;

    let mut tx = state.db.begin().await?;
    if !super::db::consume_challenge(&mut tx, &challenge).await? {
        return Err(challenge_rejected());
    }
    if !super::db::delete_entry(&mut tx, &bytes).await? {
        // Dropping the transaction rolls back, so the challenge stays usable.
        return Err(ApiError::NotFound(pubkey));
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::{REFUSED_NAME_CHARS, validate_display_name};
    use crate::api::ApiError;

    // Written as escapes: as characters, they would hide in the source. The web app pins the same
    // twelve (`REFUSED_NAME_CODE_POINTS` in web/src/areas/lend/displayName.ts).
    const REFUSED: [char; 12] = [
        '\u{200B}', // zero-width space
        '\u{202A}', // left-to-right embedding
        '\u{202B}', // right-to-left embedding
        '\u{202C}', // pop directional formatting
        '\u{202D}', // left-to-right override
        '\u{202E}', // right-to-left override
        '\u{2060}', // word joiner
        '\u{2066}', // left-to-right isolate
        '\u{2067}', // right-to-left isolate
        '\u{2068}', // first strong isolate
        '\u{2069}', // pop directional isolate
        '\u{FEFF}', // zero-width no-break space (byte-order mark)
    ];
    const INVISIBLE: &str = "display_name must not contain direction-changing or invisible \
                             characters: U+200B, U+202A to U+202E, U+2060, U+2066 to U+2069 or \
                             U+FEFF";

    /// The message `validate_display_name` refuses `name` with, or `None` when it accepts it.
    fn refusal(name: &str) -> Option<String> {
        match validate_display_name(name) {
            Ok(()) => None,
            Err(ApiError::BadRequest(message)) => Some(message),
            Err(other) => panic!("{name:?} refused with {other:?}"),
        }
    }

    #[test]
    fn refuses_what_it_refused_before() {
        assert_eq!(refusal("Acme Capital"), None);
        let length = Some("display_name must be 1 to 64 characters");
        assert_eq!(refusal("").as_deref(), length);
        assert_eq!(refusal(&"a".repeat(65)).as_deref(), length);
        assert_eq!(
            refusal(" Acme").as_deref(),
            Some("display_name must not have leading or trailing whitespace")
        );
        assert_eq!(
            refusal("Ac\u{7}me").as_deref(),
            Some("display_name must not contain control characters")
        );
    }

    #[test]
    fn refuses_each_bidi_control_and_zero_width_character_and_no_other() {
        // F11: U+202E shows "evil" as "live"; U+200B hides a character.
        assert_eq!(REFUSED_NAME_CHARS, REFUSED);
        // The General Punctuation block, where the bidi controls and the zero-width characters
        // live, and U+FEFF.
        let refused: Vec<char> = (0x2000..=0x206F)
            .chain([0xFEFF])
            .filter_map(char::from_u32)
            .filter(|c| refusal(&format!("a{c}b")).is_some())
            .collect();
        assert_eq!(refused, REFUSED);
        for c in REFUSED {
            assert_eq!(refusal(&format!("a{c}b")).as_deref(), Some(INVISIBLE));
            assert_eq!(refusal(&c.to_string()).as_deref(), Some(INVISIBLE));
        }
        assert_eq!(refusal("\u{202E}evil").as_deref(), Some(INVISIBLE));
    }

    #[test]
    fn accepts_the_joiners_in_an_emoji_sequence_and_in_persian() {
        // Woman, ZWJ, laptop: one emoji.
        assert_eq!(refusal("Dev \u{1F469}\u{200D}\u{1F4BB}"), None);
        // "I want": the ZWNJ keeps the prefix apart from the verb.
        assert_eq!(
            refusal("\u{645}\u{6CC}\u{200C}\u{62E}\u{648}\u{627}\u{647}\u{645}"),
            None
        );
    }
}
