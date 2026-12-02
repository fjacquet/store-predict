import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useTheme } from './useTheme'

const Probe = ({ id }: { id: string }) => <output data-testid={id}>{useTheme().resolved}</output>
const Setter = () => {
  const { setPreference } = useTheme()
  return (
    <button type="button" onClick={() => setPreference('dark')}>
      go
    </button>
  )
}

describe('useTheme (shared)', () => {
  afterEach(() => act(() => {}))

  it('toggle_in_one_consumer_updates_another', () => {
    render(
      <>
        <Probe id="a" />
        <Setter />
      </>,
    )
    expect(screen.getByTestId('a')).toHaveTextContent('light')
    act(() => screen.getByRole('button').click())
    expect(screen.getByTestId('a')).toHaveTextContent('dark')
    expect(document.documentElement).toHaveClass('dark')
    expect(localStorage.getItem('storepredict-theme')).toBe('dark')
  })
})
