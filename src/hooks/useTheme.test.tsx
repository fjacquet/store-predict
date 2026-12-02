import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { __resetThemeForTests, useTheme } from './useTheme'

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
  afterEach(() => {
    localStorage.removeItem('storepredict-theme')
    document.documentElement.classList.remove('dark')
    act(() => __resetThemeForTests())
  })

  it('stored_dark_preference_applies_html_dark_on_load', () => {
    localStorage.setItem('storepredict-theme', 'dark')
    __resetThemeForTests()
    expect(document.documentElement).toHaveClass('dark')
  })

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
