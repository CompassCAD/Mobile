import { Platform, useWindowDimensions } from 'react-native'

/** Web keeps the original width breakpoint (desktop browsers resize freely). */
export const WIDE_EDITOR_WIDTH = 768
/** Shortest screen side (dp/pt) that counts as a tablet. 600 is Android's sw600dp; iPad mini is 744. */
export const TABLET_MIN_SIDE = 600

/**
 * The desktop-like workspace (tool rail, Inspector, advanced options) is only for tablets and desktop.
 * Phones stay on the compact editor, in both orientations: a landscape iPhone Pro Max is 932 wide
 * but only 430 on its short side, so a plain width check would wrongly give it the tablet UI.
 */
export function isTabletLayout(width: number, height: number): boolean {
  if (Platform.OS === 'web') return width >= WIDE_EDITOR_WIDTH
  return Math.min(width, height) >= TABLET_MIN_SIDE
}

export function useIsTablet(): boolean {
  const { width, height } = useWindowDimensions()
  return isTabletLayout(width, height)
}
