/**
 * The slice of the host's shared modules this app uses. The viewer provides the real `react-native`
 * and `@react-native-async-storage/async-storage` at runtime (host API 4); these declarations only type
 * the calls, and `@dominevo/viewer-kit`'s own types import `StyleProp`, `ViewStyle` and `LayoutChangeEvent`
 * from here. Adding a prop is the review point for "does the host module really take it".
 */
declare module 'react-native' {
  import type { ComponentType, ReactNode } from 'react'

  export type StyleProp<T> = T | readonly StyleProp<T>[] | null | undefined | false

  export interface ViewStyle {
    readonly flex?: number
    readonly height?: number
    readonly flexDirection?: 'row' | 'column'
    readonly alignItems?: 'center' | 'flex-start' | 'flex-end' | 'stretch'
    readonly justifyContent?: 'center' | 'flex-start' | 'flex-end' | 'space-between'
    readonly padding?: number
    readonly paddingHorizontal?: number
    readonly paddingVertical?: number
    readonly gap?: number
    readonly backgroundColor?: string
    readonly borderRadius?: number
  }
  export interface TextStyle extends ViewStyle {
    readonly color?: string
    readonly fontSize?: number
    readonly fontWeight?: '500' | '600' | '700'
  }
  export interface LayoutChangeEvent {
    readonly nativeEvent: { readonly layout: { readonly x: number; readonly y: number; readonly width: number; readonly height: number } }
  }

  export interface ViewProps {
    readonly style?: StyleProp<ViewStyle>
    readonly testID?: string
    readonly children?: ReactNode
  }
  export interface TextProps {
    readonly style?: StyleProp<TextStyle>
    readonly numberOfLines?: number
    readonly testID?: string
    readonly children?: ReactNode
  }
  export interface RefreshControlProps {
    readonly refreshing: boolean
    readonly onRefresh: () => void
    readonly tintColor?: string
  }
  export interface ScrollViewProps extends ViewProps {
    readonly contentContainerStyle?: StyleProp<ViewStyle>
    readonly refreshControl?: ReactNode
  }

  export const View: ComponentType<ViewProps>
  export const Text: ComponentType<TextProps>
  export const ScrollView: ComponentType<ScrollViewProps>
  export const RefreshControl: ComponentType<RefreshControlProps>
  export const StyleSheet: {
    create<T extends Readonly<Record<string, ViewStyle | TextStyle>>>(styles: T): T
  }
}

declare module '@react-native-async-storage/async-storage' {
  interface AsyncStorageStatic {
    getItem(key: string): Promise<string | null>
    setItem(key: string, value: string): Promise<void>
    removeItem(key: string): Promise<void>
  }
  const AsyncStorage: AsyncStorageStatic
  export default AsyncStorage
}
