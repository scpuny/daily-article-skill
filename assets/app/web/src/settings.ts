import { createApp } from 'vue'
import SettingsApp from './SettingsApp.vue'
import { guard } from './engine/session'

// 入口守卫：系统设置需公众号登录态。大屏不校验。
guard('系统设置需先登录公众号').then(ok => {
  if (ok) createApp(SettingsApp).mount('#app')
})
