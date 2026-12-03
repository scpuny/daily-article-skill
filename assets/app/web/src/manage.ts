import { createApp } from 'vue'
import ManageApp from './ManageApp.vue'
import { guard } from './engine/session'

// 入口守卫：文章管理需公众号登录态。挂载前校验，未登录跳转登录页，
// 避免 engine 的命令式 DOM 逻辑在无登录态的页面里空跑。大屏不校验。
guard('文章管理需先登录公众号').then(ok => {
  if (ok) createApp(ManageApp).mount('#app')
})
