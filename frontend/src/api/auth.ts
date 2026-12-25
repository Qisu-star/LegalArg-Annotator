import { httpAuthService } from './httpAuth'
import { mockAuthService } from './mockAuth'

/** 默认使用前端 mock 适配器；与真实后端联调时设置 VITE_AUTH_ADAPTER=api。 */
export const usingMockAuth = import.meta.env.VITE_AUTH_ADAPTER !== 'api'

export const authService = usingMockAuth ? mockAuthService : httpAuthService
