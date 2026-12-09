import {
  Description,
  FieldError,
  Input,
  InputGroup,
  Label,
  TextField,
  type TextFieldProps,
} from '@heroui/react'
import type { ReactNode } from 'react'

import UnitText from '@/components/UnitText'

/** A field is a 48 px target, as the canvas draws it: at least the 44 px of spec section 7. */
const FIELD_HEIGHT = 'min-h-12'

export interface UiTextFieldProps extends Omit<TextFieldProps, 'children'> {
  label?: ReactNode
  placeholder?: string
  description?: ReactNode
  errorMessage?: ReactNode
  startContent?: ReactNode
  endContent?: ReactNode
  onMax?: () => void
  isMaxDisabled?: boolean
}

export function UiTextField({
  label,
  placeholder,
  description,
  errorMessage,
  isInvalid,
  startContent,
  endContent,
  onMax,
  isMaxDisabled,
  ...props
}: UiTextFieldProps) {
  const invalid = isInvalid ?? Boolean(errorMessage)
  const hasGroup = Boolean(startContent || endContent || onMax)

  return (
    <TextField isInvalid={invalid} {...props}>
      {label && (
        <Label>
          <UnitText>{label}</UnitText>
        </Label>
      )}
      {hasGroup ? (
        <InputGroup className={FIELD_HEIGHT}>
          {startContent && <InputGroup.Prefix>{startContent}</InputGroup.Prefix>}
          {/* Stretched to the group's height, so the whole field is the input's target. */}
          <InputGroup.Input placeholder={placeholder} className='min-w-0 self-stretch' />
          {onMax && (
            <button
              type='button'
              onClick={onMax}
              disabled={isMaxDisabled}
              className='text-muted cursor-pointer pr-3 text-sm font-medium underline disabled:cursor-default disabled:opacity-50'
            >
              MAX
            </button>
          )}
          {endContent && (
            <>
              <div className='w-px shrink-0 self-stretch bg-separator' />
              <InputGroup.Suffix className='whitespace-nowrap'>{endContent}</InputGroup.Suffix>
            </>
          )}
        </InputGroup>
      ) : (
        <Input placeholder={placeholder} className={FIELD_HEIGHT} />
      )}
      {description && !invalid && (
        <Description>
          <UnitText>{description}</UnitText>
        </Description>
      )}
      {invalid && errorMessage && (
        <FieldError>
          <UnitText>{errorMessage}</UnitText>
        </FieldError>
      )}
    </TextField>
  )
}
