export const VIEWS = ['upload', 'review', 'concerns', 'layout', 'compute', 'export'] as const
export type View = (typeof VIEWS)[number]
