//! Lending keys in the browser.

use bech32::primitives::decode::CheckedHrpstring;
use bech32::{Bech32m, Hrp};
use elements::secp256k1_zkp::{PublicKey, Secp256k1, XOnlyPublicKey};
use elements::{Address, AddressParams, Script};
use private_lending_core::{
    LendingKey as CoreLendingKey, lift_lending_key as core_lift, tagged_hash,
};
use rand::thread_rng;
use wasm_bindgen::prelude::*;

use crate::error::{bad_input, decode_hex, decode_hex_array, encode_hex};

const FINGERPRINT_TAG: &str = "simplicity-lending/lending-key-fingerprint/v1";

/// The human-readable part of a lending key's text, on every network.
const LENDING_KEY_HRP: Hrp = Hrp::parse_unchecked("lk");

/// A user's lending key, derived from the wallet's SLIP-77 master blinding key.
#[wasm_bindgen]
pub struct LendingKey(CoreLendingKey);

#[wasm_bindgen]
impl LendingKey {
    /// The lending key of a confidential descriptor: the master blinding key in its
    /// `slip77(<64 hex>)`.
    #[wasm_bindgen(js_name = fromDescriptor)]
    pub fn from_descriptor(descriptor: &str) -> Result<LendingKey, String> {
        const OPEN: &str = "slip77(";
        let start = descriptor
            .find(OPEN)
            .ok_or_else(|| bad_input("the descriptor has no slip77(...) key"))?
            + OPEN.len();
        let key = descriptor
            .get(start..start + 64)
            .filter(|_| descriptor[start + 64..].starts_with(')'))
            .ok_or_else(|| bad_input("slip77 must hold 64 hex characters"))?;
        Self::from_master_blinding_key(key)
    }

    /// The lending key of a master blinding key given as 64 hex characters.
    #[wasm_bindgen(js_name = fromMasterBlindingKey)]
    pub fn from_master_blinding_key(hex: &str) -> Result<LendingKey, String> {
        let mbk = decode_hex_array::<32>(hex)?;
        Ok(LendingKey(CoreLendingKey::from_master_blinding_key(&mbk)))
    }

    /// The x-only public key, 64 hex characters.
    #[wasm_bindgen(js_name = xOnlyPublicKey)]
    pub fn x_only_public_key(&self) -> String {
        encode_hex(&self.0.x_only_public_key().serialize())
    }

    /// The key as people exchange it: `lk1…`, bech32m of the x-only key, 61 characters.
    #[wasm_bindgen(js_name = keyText)]
    pub fn key_text(&self) -> String {
        encode_lending_key(&self.0.x_only_public_key())
    }

    /// A short identifier of the key, 16 hex characters.
    pub fn fingerprint(&self) -> String {
        fingerprint(&self.0.x_only_public_key().serialize())
    }

    pub(crate) fn inner(&self) -> &CoreLendingKey {
        &self.0
    }
}

/// The text of a lending key: bech32m with the human-readable part `lk` over the 32-byte x-only
/// key, 61 characters in lower case.
pub fn encode_lending_key(key: &XOnlyPublicKey) -> String {
    bech32::encode_lower::<Bech32m>(LENDING_KEY_HRP, &key.serialize())
        .expect("32 bytes fit a bech32m string")
}

/// The x-only key of a lending key's text, all upper or all lower case. `bad-input` for mixed
/// case, another prefix, a bech32 (not m) or failed checksum, nonzero padding bits, a payload of
/// other than 32 bytes, or 32 bytes that are not an x-only key.
pub fn decode_lending_key(text: &str) -> Result<XOnlyPublicKey, String> {
    let checked = CheckedHrpstring::new::<Bech32m>(text)
        .map_err(|e| bad_input(format!("not a lending key: {e}")))?;
    if checked.hrp() != LENDING_KEY_HRP {
        return Err(bad_input(format!(
            "not a lending key: the prefix is {}, not lk",
            checked.hrp()
        )));
    }
    // Nonzero padding bits would give one key a second text.
    checked
        .validate_segwit_padding()
        .map_err(|e| bad_input(format!("not a lending key: {e}")))?;
    let bytes: Vec<u8> = checked.byte_iter().collect();
    let bytes: [u8; 32] = bytes.try_into().map_err(|bytes: Vec<u8>| {
        bad_input(format!("not a lending key: {} bytes, not 32", bytes.len()))
    })?;
    XOnlyPublicKey::from_slice(&bytes).map_err(|e| bad_input(format!("not a lending key: {e}")))
}

/// [`encode_lending_key`] of an x-only key given as 64 hex characters.
#[wasm_bindgen(js_name = encodeLendingKey)]
pub fn encode_lending_key_hex(x_only_hex: &str) -> Result<String, String> {
    let key = XOnlyPublicKey::from_slice(&decode_hex_array::<32>(x_only_hex)?)
        .map_err(|e| bad_input(format!("not an x-only public key: {e}")))?;
    Ok(encode_lending_key(&key))
}

/// [`decode_lending_key`], the key as 64 lowercase hex characters.
#[wasm_bindgen(js_name = decodeLendingKey)]
pub fn decode_lending_key_hex(text: &str) -> Result<String, String> {
    Ok(encode_hex(&decode_lending_key(text)?.serialize()))
}

/// The 33-byte compressed public key (hex) of an x-only lending key, the point with even Y. It is
/// the blinding key of outputs addressed to that lending key.
#[wasm_bindgen(js_name = liftLendingKey)]
pub fn lift_lending_key(x_only_hex: &str) -> Result<String, String> {
    let key = XOnlyPublicKey::from_slice(&decode_hex_array::<32>(x_only_hex)?)
        .map_err(|e| bad_input(format!("not an x-only public key: {e}")))?;
    Ok(encode_hex(&core_lift(&key).serialize()))
}

#[wasm_bindgen(js_name = keyFingerprint)]
pub fn key_fingerprint(x_only_hex: &str) -> Result<String, String> {
    Ok(fingerprint(&decode_hex_array::<32>(x_only_hex)?))
}

/// The confidential address of a script (hex) with the blinding key (33-byte compressed key, hex)
/// on a `network`: `liquid`, `liquidtestnet` or `regtest`. LWK cannot build one with a chosen
/// blinding key. `bad-input` for a script with no address form.
#[wasm_bindgen(js_name = confidentialAddress)]
pub fn confidential_address(
    script_pubkey_hex: &str,
    blinding_key_hex: &str,
    network: &str,
) -> Result<String, String> {
    let params: &'static AddressParams = match network {
        "liquid" => &AddressParams::LIQUID,
        "liquidtestnet" => &AddressParams::LIQUID_TESTNET,
        "regtest" => &AddressParams::ELEMENTS,
        other => return Err(bad_input(format!("unknown network {other:?}"))),
    };
    let script = Script::from(decode_hex(script_pubkey_hex)?);
    let blinding_key = decode_hex_array::<33>(blinding_key_hex)?;
    let blinding_key = PublicKey::from_slice(&blinding_key)
        .map_err(|e| bad_input(format!("not a public key: {e}")))?;
    Address::from_script(&script, Some(blinding_key), params)
        .map(|address| address.to_string())
        .ok_or_else(|| bad_input("the script has no address form"))
}

/// A random compressed public key (hex). Its only use is fresh issuance entropy in an asset
/// contract's `issuer_pubkey`; the secret is discarded.
#[wasm_bindgen(js_name = freshIssuerPubkey)]
pub fn fresh_issuer_pubkey() -> String {
    let (_, public) = Secp256k1::new().generate_keypair(&mut thread_rng());
    encode_hex(&public.serialize())
}

fn fingerprint(x_only: &[u8; 32]) -> String {
    encode_hex(&tagged_hash(FINGERPRINT_TAG, &[x_only])[..8])
}

#[cfg(test)]
mod tests {
    use super::*;
    use elements::{Address, AddressParams, Script};
    use std::str::FromStr;

    #[test]
    fn confidential_address_round_trips() {
        let script = Script::from(
            vec![0x51, 0x20]
                .into_iter()
                .chain([7; 32])
                .collect::<Vec<_>>(),
        );
        let key = lift_lending_key(
            &LendingKey::from_master_blinding_key(&encode_hex(&[1; 32]))
                .unwrap()
                .x_only_public_key(),
        )
        .unwrap();
        for (network, params) in [
            ("liquid", &AddressParams::LIQUID),
            ("liquidtestnet", &AddressParams::LIQUID_TESTNET),
            ("regtest", &AddressParams::ELEMENTS),
        ] {
            let address =
                confidential_address(&encode_hex(script.as_bytes()), &key, network).unwrap();
            let parsed = Address::from_str(&address).unwrap();
            assert_eq!(parsed.script_pubkey(), script);
            assert_eq!(
                encode_hex(&parsed.blinding_pubkey.unwrap().serialize()),
                key
            );
            assert_eq!(parsed.params, params);
        }
    }

    #[test]
    fn fresh_issuer_pubkeys_differ() {
        let (a, b) = (fresh_issuer_pubkey(), fresh_issuer_pubkey());
        assert_eq!(a.len(), 66);
        assert_ne!(a, b);
    }

    #[test]
    fn bad_address_inputs_are_rejected() {
        let script = format!("5120{}", "07".repeat(32));
        let key = lift_lending_key(
            &LendingKey::from_master_blinding_key(&encode_hex(&[1; 32]))
                .unwrap()
                .x_only_public_key(),
        )
        .unwrap();
        let cases = [
            confidential_address("zz", &key, "liquid"),
            confidential_address(&script, &key, "mainnet"),
            confidential_address(&script, "02", "liquid"),
            confidential_address(&script, &format!("04{}", "11".repeat(64)), "liquid"),
            // OP_RETURN has no address form.
            confidential_address("6a", &key, "liquid"),
        ];
        for case in cases {
            let error = case.unwrap_err();
            assert!(error.starts_with("bad-input:"), "{error}");
        }
    }

    #[test]
    fn lending_key_from_descriptor_equals_the_master_blinding_key_derivation() {
        let descriptor = format!(
            "ct(slip77({}),elwpkh([d0c0ffee/84h/1h/0h]tpubD6NzVbkrYhZ4Y/<0;1>/*))#abcd1234",
            encode_hex(&[7; 32])
        );
        let key = LendingKey::from_descriptor(&descriptor).unwrap();
        let expected = CoreLendingKey::from_master_blinding_key(&[7; 32]);
        assert_eq!(
            key.x_only_public_key(),
            encode_hex(&expected.x_only_public_key().serialize())
        );
    }

    #[test]
    fn descriptor_without_slip77_is_rejected() {
        let short = "ab".repeat(31) + "a";
        let cases = [
            format!("ct({},elwpkh(xpub/0/*))", "02".repeat(32)),
            "elwpkh(xpub/0/*)".to_string(),
            "ct(slip77(xyz),elwpkh(xpub/0/*))".to_string(),
            format!("ct(slip77({short}),elwpkh(xpub/0/*))"),
        ];
        for case in cases {
            let error = LendingKey::from_descriptor(&case).err().unwrap();
            assert!(error.starts_with("bad-input:"), "{case}: {error}");
        }
    }

    const KEY_1: &str = "a9ddbd65b7c05e2f4317706cd0edd6a139b8b6ad44c0772d9805e87843ae9762";
    const TEXT_1: &str = "lk148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qwdgp3x";

    #[test]
    fn key_text_is_bech32m_of_the_x_only_key() {
        let key = LendingKey::from_master_blinding_key(&encode_hex(&[1; 32])).unwrap();
        assert_eq!(key.x_only_public_key(), KEY_1);
        assert_eq!(key.key_text(), TEXT_1);
        assert_eq!(encode_lending_key_hex(KEY_1).unwrap(), TEXT_1);
        assert_eq!(TEXT_1.len(), 61);
        assert_eq!(decode_lending_key_hex(TEXT_1).unwrap(), KEY_1);
        assert_eq!(
            decode_lending_key_hex(&TEXT_1.to_uppercase()).unwrap(),
            KEY_1
        );
    }

    #[test]
    fn bad_key_texts_are_rejected() {
        let cases = [
            // bech32, not bech32m, of the same key
            "lk148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qm3cd5y",
            // another prefix
            "lq148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qt9kgfe",
            // 31 and 33 bytes
            "lk148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawju5pkrgq",
            "lk1q25am0t9klq9ut6rzacxe58d66snnw9k44zvqaednqz7s7zr46tkynsp4a7",
            // one character changed
            "lk148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qwdgp3y",
            // mixed case
            "lk148WM6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qwdgp3x",
            // the same key with a padding bit set: a second text for one key
            "lk148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3pnmu5v5",
            // x = 0 is not on the curve
            "lk1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqggnytw",
            "",
        ];
        for case in cases {
            let error = decode_lending_key_hex(case).unwrap_err();
            assert!(error.starts_with("bad-input:"), "{case}: {error}");
        }
        assert!(
            encode_lending_key_hex(&"00".repeat(32))
                .unwrap_err()
                .starts_with("bad-input:")
        );
    }

    #[test]
    fn fingerprint_is_the_tagged_hash_prefix() {
        let key = LendingKey::from_master_blinding_key(&encode_hex(&[1; 32])).unwrap();
        assert!(key.x_only_public_key().starts_with("a9ddbd65"));
        assert!(key.x_only_public_key().ends_with("9762"));
        assert_eq!(key.fingerprint(), "1aa05299d34bb9f5");
        assert_eq!(
            key_fingerprint(&key.x_only_public_key()).unwrap(),
            "1aa05299d34bb9f5"
        );
    }
}
