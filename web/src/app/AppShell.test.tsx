import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '../i18n'
import { useSessionStore } from '../store/sessionStore'
import { AppShell } from './AppShell'

const noop = () => {}

describe('AppShell', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
  })

  it('renders the title, project name and children', () => {
    render(
      <AppShell view="upload" onNavigate={noop} projectName="Acme DC">
        <p>body</p>
      </AppShell>,
    )
    expect(screen.getByRole('heading', { name: 'StorePredict' })).toBeInTheDocument()
    expect(screen.getByText('Acme DC')).toBeInTheDocument()
    expect(screen.getByText('body')).toBeInTheDocument()
  })

  it('switching to de relabels the nav and keeps the current view', async () => {
    render(
      <AppShell view="review" onNavigate={noop} projectName="">
        <p>body</p>
      </AppShell>,
    )
    expect(screen.getByRole('button', { name: 'Review' })).toHaveAttribute('aria-current', 'page')
    await userEvent.click(screen.getByRole('button', { name: 'DE' }))
    const review = screen.getByRole('button', { name: 'Überprüfung' })
    expect(review).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Hochladen' })).not.toHaveAttribute('aria-current')
  })

  it('navigates on active items and disables unbuilt ones with a tooltip', async () => {
    const visited: string[] = []
    render(
      <AppShell view="upload" onNavigate={(v) => visited.push(v)} projectName="">
        <p>body</p>
      </AppShell>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Review' }))
    expect(visited).toEqual(['review'])
    await userEvent.click(screen.getByRole('button', { name: 'Concerns' }))
    expect(visited).toEqual(['review', 'concerns'])
    await userEvent.click(screen.getByRole('button', { name: 'Layout' }))
    expect(visited).toEqual(['review', 'concerns', 'layout'])
    const exp = screen.getByRole('button', { name: 'Export' })
    expect(exp).toBeDisabled()
    expect(exp).toHaveAttribute('title', 'Coming in v12')
  })

  it('links compute sizing to PreSizion safely', () => {
    render(
      <AppShell view="upload" onNavigate={noop} projectName="">
        <p>body</p>
      </AppShell>,
    )
    const link = screen.getByRole('link', { name: 'Compute Sizing' })
    expect(link).toHaveAttribute('href', 'https://fjacquet.github.io/presizion/')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link.getAttribute('rel')).toMatch(/noopener/)
  })

  it('beforeunload_guard_only_while_review_edits_exist', () => {
    const fire = () => {
      const e = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(e)
      return e.defaultPrevented
    }
    useSessionStore.getState().reset()
    render(
      <AppShell view="upload" onNavigate={noop} projectName="">
        <p>body</p>
      </AppShell>,
    )
    expect(fire()).toBe(false)
    act(() => {
      useSessionStore.getState().loadRows([], ['a.xlsx'])
      useSessionStore.getState().setOverride(0, { confirmed: true })
    })
    expect(fire()).toBe(true)
    act(() => useSessionStore.getState().reset())
    expect(fire()).toBe(false)
  })
})
