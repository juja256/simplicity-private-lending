import { buttonVariants, Dropdown } from '@heroui/react'

import MonitorIcon from '@/components/icons/MonitorIcon'
import MoonIcon from '@/components/icons/MoonIcon'
import SunIcon from '@/components/icons/SunIcon'
import { useThemeChoice } from '@/theme/browserTheme'
import type { ThemeChoice } from '@/theme/theme'

const CHOICES: { id: ThemeChoice; label: string; Icon: typeof SunIcon }[] = [
  { id: 'system', label: 'System', Icon: MonitorIcon },
  { id: 'light', label: 'Light', Icon: SunIcon },
  { id: 'dark', label: 'Dark', Icon: MoonIcon },
]

/**
 * The theme menu of every top bar (spec 5.1): System follows the device, Light and Dark override
 * it in this browser. The trigger shows the current choice.
 */
export default function ThemeSwitch() {
  const [choice, setChoice] = useThemeChoice()
  const Current = CHOICES.find(({ id }) => id === choice)?.Icon ?? MonitorIcon

  return (
    <Dropdown.Root>
      <Dropdown.Trigger
        aria-label='Theme'
        className={`${buttonVariants({ variant: 'ghost', isIconOnly: true })} min-h-11 min-w-11`}
      >
        <Current className='size-5' />
      </Dropdown.Trigger>
      <Dropdown.Popover placement='bottom end'>
        <Dropdown.Menu
          aria-label='Theme'
          selectionMode='single'
          disallowEmptySelection
          selectedKeys={[choice]}
          onSelectionChange={keys => {
            const [picked] = keys === 'all' ? [] : [...keys]
            if (picked === 'system' || picked === 'light' || picked === 'dark') setChoice(picked)
          }}
        >
          {CHOICES.map(({ id, label, Icon }) => (
            <Dropdown.Item key={id} id={id} textValue={label}>
              <Icon className='size-4' />
              {label}
              <Dropdown.ItemIndicator />
            </Dropdown.Item>
          ))}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  )
}
