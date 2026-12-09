import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('../views/Login.vue')
  },
  {
    path: '/',
    component: () => import('../layout/Layout.vue'),
    redirect: '/dashboard',
    children: [
      { path: 'dashboard', name: 'Dashboard', component: () => import('../views/Dashboard.vue') },
      { path: 'users', name: 'Users', component: () => import('../views/Users.vue') },
      { path: 'files', name: 'Files', component: () => import('../views/Files.vue') },
      { path: 'categories', name: 'Categories', component: () => import('../views/Categories.vue') },
      { path: 'team-recruits', name: 'TeamRecruits', component: () => import('../views/TeamRecruits.vue') },
      { path: 'ranking', name: 'Ranking', component: () => import('../views/Ranking.vue') },
      { path: 'download-logs', name: 'DownloadLogs', component: () => import('../views/DownloadLogs.vue') },
      { path: 'ad-records', name: 'AdRecords', component: () => import('../views/AdRecords.vue') },
      { path: 'ai-chat', name: 'AIChat', component: () => import('../views/AIChat.vue') },
      { path: 'announcements', name: 'Announcements', component: () => import('../views/Announcements.vue') },
      { path: 'app-downloads', name: 'AppDownloads', component: () => import('../views/AppDownloads.vue') },
      { path: 'settings', name: 'Settings', component: () => import('../views/Settings.vue') }
    ]
  }
]

const router = createRouter({
  history: createWebHistory('/admin/'),
  routes
})

router.beforeEach((to, from, next) => {
  const token = localStorage.getItem('admin_token')
  if (to.path !== '/login' && !token) {
    next('/login')
  } else {
    next()
  }
})

export default router
