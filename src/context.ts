import { createContext, useContext } from 'react'
import type {
  Account,
  Action,
  Bootstrap,
  City,
  Journey,
  Place,
  Plan,
  Profile,
  State,
  Trip,
  Turn
} from './model'
export type Page = 'home' | 'chat' | 'discover' | 'trips'
export type Sheet =
  | 'login'
  | 'prefs'
  | 'choice'
  | 'model'
  | 'spot'
  | 'map'
  | 'check'
  | 'sources'
  | 'score'
  | 'studio'
  | 'study'
  | 'details'
  | 'about'
  | 'calendar'
  | 'weather'
  | 'more'
  | 'stop'
  | 'pick'
  | 'history'
export type Panel = { kind: Sheet; id?: string; tab?: string; turn?: string }
export type AppValue = {
  data: Bootstrap
  city: City
  spot: (id: string) => Place
  page: Page
  go: (p: Page) => void
  turns: Turn[]
  turn?: Turn
  plan?: Plan
  pending: string
  waiting: boolean
  provider: string
  useModel: (id: string) => void
  send: (text: string, action?: Action, snapshot?: State, reset?: boolean) => Promise<void>
  cancel: () => void
  begin: () => void
  undo: () => void
  restore: (j: Journey) => void
  draft: string
  write: (s: string) => void
  filters: Partial<Trip>
  setFilters: (f: Partial<Trip>) => void
  panel: Panel | null
  open: (kind: Sheet, id?: string, tab?: string, turn?: string) => void
  close: () => void
  selected: string
  select: (id: string) => void
  toast: (s: string) => void
  fav: (id: string) => void
  prefs: (action: string, key?: string, value?: string | boolean) => Promise<void>
  profile: (p: Profile) => void
  account: (a: Account) => void
  logout: () => void
  save: () => void
  journeys: (j: Journey[]) => void
  confirm: (turn: Turn, yes: boolean) => void
  patchTurn: (id: string, v: Partial<Turn>) => void
  explore: (filter: string) => void
  filter: string
  download: () => void
  mute: (area: string) => void
  blocked: string[]
  busy: boolean
  activeTripTab: string
  setTripTab: (t: string) => void
}
export const Context = createContext<AppValue | null>(null)
export function useApp() {
  const v = useContext(Context)
  if (!v) throw Error('missing application')
  return v
}
