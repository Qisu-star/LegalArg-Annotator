import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './styles/tokens.css'
import './styles/app.css'
import './styles/stage1.css'
import './styles/cutting-workbench.css'
import './styles/teaching.css'

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')
