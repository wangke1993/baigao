import { computed, reactive } from 'vue'
import { TOKEN_KEY } from '@/core/env'
import { isTokenValid, memberFromToken } from '@/core/jwt'
import { getStorage, removeStorage, setStorage } from '@/core/storage'
import type { MemberInfo } from '@/types/models'

interface UserState {
  token: string
  member: MemberInfo | null
}

const state = reactive<UserState>({
  token: '',
  member: null
})

function restore(): void {
  const token = getStorage<string>(TOKEN_KEY, '')
  if (token && isTokenValid(token)) {
    state.token = token
    state.member = memberFromToken(token)
    return
  }
  if (token) {
    removeStorage(TOKEN_KEY)
  }
  state.token = ''
  state.member = null
}

function setSession(token: string): void {
  state.token = token
  state.member = memberFromToken(token)
  setStorage(TOKEN_KEY, token)
}

function setMember(member: MemberInfo | null): void {
  state.member = member
}

function clear(): void {
  state.token = ''
  state.member = null
  removeStorage(TOKEN_KEY)
}

export function useUser() {
  const isLogin = computed(() => !!state.token && isTokenValid(state.token))
  return {
    state,
    isLogin,
    restore,
    setSession,
    setMember,
    clear
  }
}

export { state as userState }
