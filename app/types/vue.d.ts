declare module 'vue' {
  export interface Ref<T> {
    value: T
  }

  export function ref<T>(value: T): Ref<T>
  export function reactive<T extends object>(target: T): T
  export function computed<T>(getter: () => T): Ref<T>
  export function nextTick(fn?: () => void): Promise<void>
  export function createSSRApp(component: any): any
}
