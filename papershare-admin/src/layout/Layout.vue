<template>
  <el-container class="layout">
    <!-- 移动端遮罩 -->
    <div class="mobile-overlay" v-if="sidebarVisible" @click="sidebarVisible = false"></div>
    
    <!-- 侧边栏 -->
    <el-aside :width="sidebarWidth" :class="['aside', { 'mobile-visible': sidebarVisible }]">
      <div class="logo">
        <img src="https://love.mytx.fun/833718476714676224.jpeg" alt="logo" />
        <span v-if="!isCollapsed">资料共享平台</span>
      </div>
      <el-menu :default-active="route.path" router :collapse="isCollapsed" @select="handleMenuSelect">
        <el-menu-item index="/dashboard">
          <el-icon><DataAnalysis /></el-icon>
          <span>数据概览</span>
        </el-menu-item>
        
        <!-- 用户管理 -->
        <el-sub-menu index="user">
          <template #title>
            <el-icon><User /></el-icon>
            <span>用户管理</span>
          </template>
          <el-menu-item index="/users">
            <el-icon><UserFilled /></el-icon>
            <span>用户列表</span>
          </el-menu-item>
          <el-menu-item index="/download-logs">
            <el-icon><Download /></el-icon>
            <span>下载日志</span>
          </el-menu-item>
          <el-menu-item index="/ad-records">
            <el-icon><VideoPlay /></el-icon>
            <span>广告记录</span>
          </el-menu-item>
        </el-sub-menu>
        
        <!-- 资源管理 -->
        <el-sub-menu index="resource">
          <template #title>
            <el-icon><FolderOpened /></el-icon>
            <span>资源管理</span>
          </template>
          <el-menu-item index="/files">
            <el-icon><Document /></el-icon>
            <span>文件管理</span>
          </el-menu-item>
          <el-menu-item index="/categories">
            <el-icon><Collection /></el-icon>
            <span>分类管理</span>
          </el-menu-item>
          <el-menu-item index="/team-recruits">
            <el-icon><UserFilled /></el-icon>
            <span>团队招募</span>
          </el-menu-item>
          <el-menu-item index="/ranking">
            <el-icon><Trophy /></el-icon>
            <span>分享排行</span>
          </el-menu-item>
        </el-sub-menu>
        
        <!-- 系统管理 -->
        <el-sub-menu index="system">
          <template #title>
            <el-icon><Setting /></el-icon>
            <span>系统管理</span>
          </template>
          <el-menu-item index="/announcements">
            <el-icon><Bell /></el-icon>
            <span>公告管理</span>
          </el-menu-item>
          <el-menu-item index="/app-downloads">
            <el-icon><Download /></el-icon>
            <span>软件下载</span>
          </el-menu-item>
          <el-menu-item index="/settings">
            <el-icon><Tools /></el-icon>
            <span>系统设置</span>
          </el-menu-item>
        </el-sub-menu>
        
        <el-menu-item index="/ai-chat">
          <el-icon><ChatDotRound /></el-icon>
          <span>AI助手</span>
        </el-menu-item>
      </el-menu>
    </el-aside>
    
    <el-container class="main-container">
      <el-header class="header">
        <div class="header-left">
          <el-button class="menu-btn" text @click="toggleSidebar">
            <el-icon :size="20"><Fold v-if="!isMobile && !isCollapsed" /><Expand v-else /></el-icon>
          </el-button>
          <div class="tabs-wrapper">
            <div 
              v-for="tab in tabs" 
              :key="tab.path" 
              :class="['tab-item', { active: route.path === tab.path }]"
              @click="switchTab(tab)"
            >
              <span class="tab-title">{{ tab.title }}</span>
              <el-icon v-if="tab.path !== '/dashboard'" class="tab-close" @click.stop="closeTab(tab)"><Close /></el-icon>
            </div>
          </div>
        </div>
        <div class="header-right">
          <button
            class="update-pill"
            :class="{ 'has-update': updateInfo?.has_update }"
            @click="openUpdateDialog"
            :title="updateInfo?.has_update ? `发现新版本 ${updateInfo?.latest?.version}` : '系统版本状态'"
          >
            <span class="update-dot" v-if="updateInfo?.has_update"></span>
            <el-icon :size="14"><Refresh /></el-icon>
            <span class="update-text">
              {{
                checkingUpdate
                  ? '检测中...'
                  : updateInfo?.has_update
                    ? `新版本 ${updateInfo?.latest?.version}`
                    : (updateInfo?.current?.version || '版本检测')
              }}
            </span>
          </button>
          <button class="ai-toggle" @click="toggleAIWidget" title="AI助手">
            <img src="https://love.mytx.fun/850308971003777024.png" class="ai-icon" />
          </button>
          <button class="theme-toggle" @click="toggleTheme">
            <el-icon :size="18"><Moon v-if="!isDark" /><Sunny v-else /></el-icon>
          </button>
          <el-dropdown trigger="click" @command="handleCommand">
            <div class="user-dropdown">
              <el-avatar :size="32" :src="adminUser?.avatar || defaultAvatar" />
              <span class="username">{{ adminUser?.username || '管理员' }}</span>
              <el-icon><ArrowDown /></el-icon>
            </div>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item disabled>
                  <div class="user-info">
                    <el-avatar :size="40" :src="adminUser?.avatar || defaultAvatar" />
                    <div class="user-detail">
                      <div class="name">{{ adminUser?.username || '管理员' }}</div>
                      <div class="email">{{ adminUser?.email || '' }}</div>
                    </div>
                  </div>
                </el-dropdown-item>
                <el-dropdown-item divided command="profile">
                  <el-icon><User /></el-icon>个人信息
                </el-dropdown-item>
                <el-dropdown-item command="logout">
                  <el-icon><SwitchButton /></el-icon>退出登录
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>
      <el-main class="main">
        <router-view />
      </el-main>
    </el-container>

    <!-- 版本检测与一键更新弹窗 -->
    <el-dialog v-model="updateDialogVisible" title="系统版本与一键更新" width="480px" destroy-on-close>
      <div v-if="updateInfo" class="update-dialog-body">
        <div class="version-row">
          <span class="version-label">当前版本</span>
          <el-tag size="small" type="info">{{ updateInfo.current?.version || 'dev' }}</el-tag>
        </div>
        <div class="version-row">
          <span class="version-label">最新 Release</span>
          <el-tag v-if="updateInfo.latest" size="small" :type="updateInfo.has_update ? 'warning' : 'success'">
            {{ updateInfo.latest.version }}
          </el-tag>
          <span v-else class="text-muted">暂无 Release</span>
        </div>
        <div class="version-row" v-if="updateInfo.latest?.published_at">
          <span class="version-label">发布时间</span>
          <span class="version-value">{{ new Date(updateInfo.latest.published_at).toLocaleString() }}</span>
        </div>
        <div v-if="updateInfo.latest?.body" class="release-notes">
          <div class="notes-title">更新说明</div>
          <pre class="notes-content">{{ updateInfo.latest.body }}</pre>
        </div>
      </div>
      <div v-else class="text-muted" style="padding: 12px 0;">暂未获取到版本信息，请点击重新检测。</div>
      <template #footer>
        <div class="update-dialog-footer">
          <el-button @click="fetchSystemUpdate(true)" :loading="checkingUpdate">重新检测</el-button>
          <el-button
            v-if="updateInfo?.latest?.html_url"
            tag="a"
            :href="updateInfo.latest.html_url"
            target="_blank"
          >
            查看 Release
          </el-button>
          <el-button
            v-if="updateInfo?.has_update && updateInfo?.can_deploy"
            type="primary"
            :loading="deployingUpdate"
            @click="handleOneClickDeploy"
          >
            一键部署最新版本
          </el-button>
        </div>
      </template>
    </el-dialog>

    <!-- AI 悬浮窗 -->
    <div 
      v-show="showAIWidget" 
      class="ai-widget"
      :style="{ left: widgetPos.x + 'px', top: widgetPos.y + 'px' }"
      ref="aiWidgetRef"
    >
      <div class="ai-widget-header" @mousedown="startDrag" @touchstart="startDrag">
        <div class="ai-widget-title">
          <img src="https://love.mytx.fun/825771889669574656.gif" class="ai-widget-avatar" />
          <span>AI 助手</span>
        </div>
        <div class="ai-widget-actions">
          <button class="widget-btn" @click="clearAIMessages" title="清空对话">
            <el-icon><Delete /></el-icon>
          </button>
          <button class="widget-btn" @click="closeAIWidget" title="关闭">
            <el-icon><Close /></el-icon>
          </button>
        </div>
      </div>
      <div class="ai-widget-body">
        <div class="ai-messages" ref="aiMessagesRef">
          <div v-if="aiMessages.length === 0" class="ai-welcome">
            <p>你好，我是管理助手</p>
            <p class="ai-welcome-tip">可以帮你管理用户、文件等</p>
          </div>
          <div v-for="(msg, idx) in aiMessages" :key="idx" :class="['ai-msg', msg.role]">
            <img v-if="msg.role === 'assistant'" class="ai-avatar" src="https://love.mytx.fun/825771889669574656.gif" />
            <div class="ai-msg-content">
              <div class="ai-msg-text" v-html="formatMessage(msg.content)"></div>
            </div>
          </div>
          <div v-if="aiLoading" class="ai-msg assistant">
            <img class="ai-avatar" src="https://love.mytx.fun/825771889669574656.gif" />
            <div class="ai-msg-content">
              <div class="ai-msg-text typing">
                <span class="dot"></span><span class="dot"></span><span class="dot"></span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="ai-widget-footer">
        <input 
          v-model="aiInput" 
          class="ai-input"
          placeholder="输入指令..." 
          @keyup.enter="sendAIMessage"
          :disabled="aiLoading"
        />
        <button class="ai-send-btn" @click="sendAIMessage" :disabled="aiLoading || !aiInput.trim()">
          <el-icon><Promotion /></el-icon>
        </button>
      </div>
    </div>
  </el-container>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Sunny, Moon, FolderOpened, ArrowDown, User, Download, ChatDotRound, Delete, Promotion, VideoPlay, Collection, UserFilled, Tools, Bell, Refresh } from '@element-plus/icons-vue'
import { useDark } from '@vueuse/core'
import { ElMessage, ElMessageBox } from 'element-plus'
import api, { adminApi } from '../api'

const route = useRoute()
const router = useRouter()
const isDark = useDark()
const defaultAvatar = 'https://love.mytx.fun/833718476714676224.jpeg'

// 版本检测与一键更新
const updateInfo = ref(null)
const checkingUpdate = ref(false)
const deployingUpdate = ref(false)
const updateDialogVisible = ref(false)

const fetchSystemUpdate = async (showTip = false) => {
  checkingUpdate.value = true
  try {
    const res = await adminApi.checkSystemUpdate()
    updateInfo.value = res.data || res
    if (showTip) {
      ElMessage.success(updateInfo.value?.message || '版本检测完成')
    }
  } catch (e) {
    if (showTip) {
      ElMessage.error(e?.response?.data?.detail || '检测版本失败')
    }
  } finally {
    checkingUpdate.value = false
  }
}

const openUpdateDialog = () => {
  updateDialogVisible.value = true
  if (!updateInfo.value) {
    fetchSystemUpdate(false)
  }
}

const handleOneClickDeploy = async () => {
  const targetVer = updateInfo.value?.latest?.version || ''
  try {
    await ElMessageBox.confirm(
      `确认下载并部署最新版本 ${targetVer} 吗？更新完成后服务将自动重启。`,
      '一键部署确认',
      { type: 'warning', confirmButtonText: '立即部署', cancelButtonText: '取消' }
    )
  } catch {
    return
  }

  deployingUpdate.value = true
  try {
    const res = await adminApi.deploySystemUpdate()
    const msg = res.data?.message || res.message || `已更新至 ${targetVer}，服务正在重启...`
    ElMessage.success(msg)
    updateDialogVisible.value = false
    setTimeout(() => {
      window.location.reload()
    }, 4500)
  } catch (e) {
    ElMessage.error(e?.response?.data?.detail || '一键部署失败')
  } finally {
    deployingUpdate.value = false
  }
}

// AI 悬浮窗相关
const showAIWidget = ref(false)
const aiMessages = ref([])
const aiInput = ref('')
const aiLoading = ref(false)
const aiMessagesRef = ref(null)
const aiWidgetRef = ref(null)
const widgetPos = ref({ x: window.innerWidth - 380, y: 100 })
const isDragging = ref(false)
const dragOffset = ref({ x: 0, y: 0 })

// 加载位置 & 自动检测版本更新
onMounted(() => {
  fetchSystemUpdate(false)
  const pos = localStorage.getItem('ai_widget_pos')
  if (pos) {
    try {
      const p = JSON.parse(pos)
      widgetPos.value = { x: Math.min(p.x, window.innerWidth - 360), y: Math.min(p.y, window.innerHeight - 400) }
    } catch (e) {}
  }
})

// 保存位置
const savePosition = () => {
  localStorage.setItem('ai_widget_pos', JSON.stringify(widgetPos.value))
}

// 保存当前对话到历史记录
const saveToHistory = () => {
  if (aiMessages.value.length === 0) return
  
  const chatHistory = JSON.parse(localStorage.getItem('ai_chat_history') || '[]')
  const title = aiMessages.value[0]?.content?.slice(0, 20) + (aiMessages.value[0]?.content?.length > 20 ? '...' : '')
  const now = new Date()
  const timeStr = `${now.getMonth() + 1}/${now.getDate()} ${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`
  
  const newChat = {
    id: Date.now(),
    title,
    time: timeStr,
    messages: aiMessages.value.map(m => ({ ...m }))
  }
  
  chatHistory.unshift(newChat)
  // 最多保留20条
  if (chatHistory.length > 20) chatHistory.length = 20
  localStorage.setItem('ai_chat_history', JSON.stringify(chatHistory))
}

const toggleAIWidget = () => {
  if (showAIWidget.value) {
    // 关闭时保存到历史
    saveToHistory()
    showAIWidget.value = false
    aiMessages.value = []
  } else {
    // 打开时是新对话
    aiMessages.value = []
    showAIWidget.value = true
  }
}

const closeAIWidget = () => {
  saveToHistory()
  showAIWidget.value = false
  aiMessages.value = []
}

const clearAIMessages = () => {
  aiMessages.value = []
}

// 拖动功能
const startDrag = (e) => {
  isDragging.value = true
  const clientX = e.touches ? e.touches[0].clientX : e.clientX
  const clientY = e.touches ? e.touches[0].clientY : e.clientY
  dragOffset.value = {
    x: clientX - widgetPos.value.x,
    y: clientY - widgetPos.value.y
  }
  document.addEventListener('mousemove', onDrag)
  document.addEventListener('mouseup', stopDrag)
  document.addEventListener('touchmove', onDrag)
  document.addEventListener('touchend', stopDrag)
}

const onDrag = (e) => {
  if (!isDragging.value) return
  e.preventDefault()
  const clientX = e.touches ? e.touches[0].clientX : e.clientX
  const clientY = e.touches ? e.touches[0].clientY : e.clientY
  let newX = clientX - dragOffset.value.x
  let newY = clientY - dragOffset.value.y
  // 边界限制
  newX = Math.max(0, Math.min(newX, window.innerWidth - 360))
  newY = Math.max(0, Math.min(newY, window.innerHeight - 100))
  widgetPos.value = { x: newX, y: newY }
}

const stopDrag = () => {
  isDragging.value = false
  savePosition()
  document.removeEventListener('mousemove', onDrag)
  document.removeEventListener('mouseup', stopDrag)
  document.removeEventListener('touchmove', onDrag)
  document.removeEventListener('touchend', stopDrag)
}

const adminUser = computed(() => {
  const str = localStorage.getItem('admin_user')
  return str ? JSON.parse(str) : null
})

const handleCommand = (command) => {
  if (command === 'logout') {
    handleLogout()
  } else if (command === 'profile') {
    ElMessageBox.alert(
      `<div style="text-align:center">
        <img src="${adminUser.value?.avatar || defaultAvatar}" style="width:60px;height:60px;border-radius:50%;margin-bottom:12px" />
        <div style="font-size:16px;font-weight:600;margin-bottom:4px">${adminUser.value?.username || '管理员'}</div>
        <div style="color:#909399;font-size:13px">${adminUser.value?.email || ''}</div>
      </div>`,
      '个人信息',
      { dangerouslyUseHTMLString: true, confirmButtonText: '确定' }
    )
  }
}

const formatMessage = (text) => {
  if (!text) return ''
  return text.replace(/\n/g, '<br>')
}

const sendAIMessage = async () => {
  if (!aiInput.value.trim() || aiLoading.value) return
  
  const userMsg = aiInput.value.trim()
  aiMessages.value.push({ role: 'user', content: userMsg })
  aiInput.value = ''
  aiLoading.value = true
  
  await nextTick()
  scrollToBottom()
  
  try {
    const history = aiMessages.value.slice(-10).map(m => ({ role: m.role, content: m.content }))
    const res = await api.post('/admin/ai-chat', { message: userMsg, history: history.slice(0, -1) })
    aiMessages.value.push({ role: 'assistant', content: res.reply })
  } catch (e) {
    aiMessages.value.push({ role: 'assistant', content: '请求失败，请稍后重试' })
  }
  
  aiLoading.value = false
  await nextTick()
  scrollToBottom()
}

const scrollToBottom = () => {
  if (aiMessagesRef.value) {
    aiMessagesRef.value.scrollTop = aiMessagesRef.value.scrollHeight
  }
}

const toggleTheme = async (event) => {
  const isAppearanceTransition = document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  
  if (!isAppearanceTransition) {
    isDark.value = !isDark.value
    return
  }

  const x = event.clientX
  const y = event.clientY
  const endRadius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  const willBeDark = !isDark.value

  if (!willBeDark) document.documentElement.classList.add('theme-transition-reverse')

  const transition = document.startViewTransition(async () => {
    isDark.value = willBeDark
    await nextTick()
  })

  await transition.ready
  document.documentElement.animate(
    { clipPath: willBeDark
        ? [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`]
        : [`circle(${endRadius}px at ${x}px ${y}px)`, `circle(0px at ${x}px ${y}px)`]
    },
    { duration: 500, easing: 'ease-in-out', pseudoElement: willBeDark ? '::view-transition-new(root)' : '::view-transition-old(root)' }
  )

  await transition.finished
  document.documentElement.classList.remove('theme-transition-reverse')
}

const isMobile = ref(false)
const isCollapsed = ref(false)
const sidebarVisible = ref(false)

const tabs = ref([{ path: '/dashboard', title: '首页' }])
const menuMap = {
  '/dashboard': '首页', '/users': '用户列表', '/files': '文件管理', '/categories': '分类管理',
  '/ranking': '分享排行', '/download-logs': '下载日志', '/ad-records': '广告记录', '/ai-chat': 'AI助手',
  '/announcements': '公告管理', '/app-downloads': '软件下载', '/settings': '系统设置'
}

const sidebarWidth = computed(() => isMobile.value ? '160px' : (isCollapsed.value ? '52px' : '160px'))

const addTab = (path) => {
  if (!menuMap[path]) return
  if (!tabs.value.find(t => t.path === path)) tabs.value.push({ path, title: menuMap[path] })
}

const switchTab = (tab) => router.push(tab.path)

const closeTab = (tab) => {
  if (tab.path === '/dashboard') return
  const index = tabs.value.findIndex(t => t.path === tab.path)
  if (index === -1) return
  tabs.value.splice(index, 1)
  if (route.path === tab.path && tabs.value.length > 0) router.push(tabs.value[tabs.value.length - 1].path)
}

watch(() => route.path, (path) => addTab(path), { immediate: true })

const checkMobile = () => {
  isMobile.value = window.innerWidth < 768
  if (isMobile.value) sidebarVisible.value = false
}

const toggleSidebar = () => {
  if (isMobile.value) sidebarVisible.value = !sidebarVisible.value
  else isCollapsed.value = !isCollapsed.value
}

const handleMenuSelect = () => { if (isMobile.value) sidebarVisible.value = false }

const handleLogout = () => {
  localStorage.removeItem('admin_token')
  localStorage.removeItem('admin_user')
  router.push('/login')
}

onMounted(() => {
  checkMobile()
  window.addEventListener('resize', checkMobile)
})

onUnmounted(() => {
  window.removeEventListener('resize', checkMobile)
})
</script>

<style scoped>
.layout { min-height: 100vh; }

.aside { 
  background: var(--el-bg-color);
  border-right: 1px solid var(--el-border-color-light);
  transition: width 0.3s;
  overflow: hidden;
}

.logo {
  height: 50px;
  display: flex;
  align-items: center;
  padding: 0 14px;
  border-bottom: 1px solid var(--el-border-color-light);
  overflow: hidden;
  white-space: nowrap;
}

.logo img { width: 28px; height: 28px; border-radius: 6px; margin-right: 10px; flex-shrink: 0; }
.logo span { font-size: 14px; font-weight: 600; color: var(--el-text-color-primary); }

:deep(.el-menu) { border-right: none; background: transparent; padding: 6px 0; }
:deep(.el-menu-item) { height: 40px; line-height: 40px; margin: 2px 6px; padding: 0 12px !important; border-radius: 6px; font-size: 13px; transition: all 0.2s; }
:deep(.el-menu-item .el-icon) { font-size: 16px; margin-right: 8px; }
:deep(.el-menu-item:hover) { background: var(--el-fill-color); }
:deep(.el-menu-item.is-active) { background: var(--el-color-primary-light-9); color: var(--el-color-primary); }
:deep(.el-sub-menu) { margin: 2px 6px; }
:deep(.el-sub-menu .el-sub-menu__title) { height: 40px; line-height: 40px; padding: 0 12px !important; border-radius: 6px; font-size: 13px; transition: all 0.2s; }
:deep(.el-sub-menu .el-sub-menu__title:hover) { background: var(--el-fill-color); }
:deep(.el-sub-menu .el-sub-menu__title .el-icon) { font-size: 16px; margin-right: 8px; }
:deep(.el-sub-menu .el-menu) { background: transparent; }
:deep(.el-sub-menu .el-menu-item) { margin: 1px 0; padding-left: 40px !important; }
:deep(.el-menu--collapse) { width: 64px; }
:deep(.el-menu--collapse .el-menu-item) { margin: 2px 4px; padding: 0 !important; justify-content: center; }
:deep(.el-menu--collapse .el-menu-item .el-icon) { margin-right: 0; }
:deep(.el-menu--collapse .el-sub-menu) { margin: 2px 4px; }
:deep(.el-menu--collapse .el-sub-menu .el-sub-menu__title) { padding: 0 !important; justify-content: center; }
:deep(.el-menu--collapse .el-sub-menu .el-sub-menu__title .el-icon) { margin-right: 0; }

.header {
  background: var(--el-bg-color);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  border-bottom: 1px solid var(--el-border-color-light);
  height: 50px;
}

.header-left { display: flex; align-items: center; gap: 6px; flex: 1; overflow: hidden; }
.header-right { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
.menu-btn { padding: 6px; }

.theme-toggle, .ai-toggle {
  width: 36px; height: 36px; border-radius: 8px; border: none;
  background: var(--el-fill-color-darker); cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  transition: all 0.2s; padding: 0;
}
.theme-toggle { color: var(--el-text-color-primary); }
.theme-toggle:hover, .ai-toggle:hover { background: var(--el-fill-color-dark); }
.ai-icon { width: 22px; height: 22px; object-fit: contain; }

.update-pill {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--el-border-color);
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
}
.update-pill:hover {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
}
.update-pill.has-update {
  border-color: var(--el-color-warning);
  background: var(--el-color-warning-light-9);
  color: var(--el-color-warning-dark-2);
  font-weight: 500;
}
.update-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--el-color-danger);
}
.update-dialog-body { display: flex; flex-direction: column; gap: 12px; }
.version-row { display: flex; align-items: center; justify-content: space-between; font-size: 13px; }
.version-label { color: var(--el-text-color-secondary); }
.version-value { color: var(--el-text-color-primary); }
.release-notes { margin-top: 4px; }
.notes-title { font-size: 12px; color: var(--el-text-color-secondary); margin-bottom: 6px; }
.notes-content {
  margin: 0;
  padding: 10px 12px;
  max-height: 200px;
  overflow-y: auto;
  border-radius: 8px;
  background: var(--el-fill-color-light);
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}
.update-dialog-footer { display: flex; justify-content: flex-end; gap: 8px; }

.user-dropdown { display: flex; align-items: center; gap: 8px; cursor: pointer; padding: 4px 8px; border-radius: 6px; transition: background 0.2s; }
.user-dropdown:hover { background: var(--el-fill-color); }
.user-dropdown .username { font-size: 13px; color: var(--el-text-color-primary); max-width: 80px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.user-info { display: flex; align-items: center; gap: 12px; padding: 8px 0; }
.user-detail .name { font-size: 14px; font-weight: 600; color: var(--el-text-color-primary); }
.user-detail .email { font-size: 12px; color: var(--el-text-color-secondary); margin-top: 2px; }

.tabs-wrapper { display: flex; align-items: center; gap: 4px; overflow-x: auto; flex: 1; padding: 4px 0; }
.tabs-wrapper::-webkit-scrollbar { height: 0; }
.tab-item { display: flex; align-items: center; gap: 4px; padding: 4px 10px; background: var(--el-fill-color); border-radius: 4px; cursor: pointer; white-space: nowrap; font-size: 12px; color: var(--el-text-color-regular); transition: all 0.2s; }
.tab-item:hover { background: var(--el-fill-color-dark); }
.tab-item.active { background: var(--el-color-primary); color: #fff; }
.tab-close { font-size: 10px; border-radius: 50%; padding: 2px; transition: background 0.2s; }
.tab-close:hover { background: rgba(0, 0, 0, 0.1); }
.tab-item.active .tab-close:hover { background: rgba(255, 255, 255, 0.2); }

.main-container { flex: 1; overflow: hidden; }
.main { background: var(--el-fill-color-lighter); padding: 14px; overflow-y: auto; }
.mobile-overlay { display: none; }

/* AI 悬浮窗样式 */
.ai-widget {
  position: fixed;
  width: 350px;
  height: 450px;
  background: var(--el-bg-color);
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
  display: flex;
  flex-direction: column;
  z-index: 2000;
  overflow: hidden;
  border: 1px solid var(--el-border-color);
}

.ai-widget-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  background: var(--el-bg-color-overlay);
  color: var(--el-text-color-primary);
  cursor: move;
  user-select: none;
  border-bottom: 1px solid var(--el-border-color-light);
}

.ai-widget-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  font-weight: 600;
}

.ai-widget-avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
}

.ai-widget-actions {
  display: flex;
  gap: 6px;
}

.widget-btn {
  width: 26px;
  height: 26px;
  border: none;
  background: var(--el-fill-color);
  color: var(--el-text-color-regular);
  border-radius: 6px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.2s;
}

.widget-btn:hover {
  background: var(--el-fill-color-dark);
  color: var(--el-text-color-primary);
}

.ai-widget-body {
  flex: 1;
  overflow: hidden;
  background: var(--el-bg-color);
}

.ai-messages {
  height: 100%;
  overflow-y: auto;
  padding: 14px;
}

.ai-welcome {
  text-align: center;
  padding: 30px 20px;
  color: var(--el-text-color-secondary);
}

.ai-welcome p { margin: 0; }
.ai-welcome-tip { font-size: 12px; margin-top: 6px; }

.ai-msg {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.ai-msg.user {
  flex-direction: row-reverse;
}

.ai-avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  flex-shrink: 0;
}

.ai-msg-content {
  max-width: 80%;
}

.ai-msg-text {
  padding: 10px 12px;
  border-radius: 12px;
  font-size: 13px;
  line-height: 1.5;
  word-break: break-word;
}

.ai-msg.user .ai-msg-text {
  background: var(--el-color-primary);
  color: #fff;
  border-radius: 12px 12px 4px 12px;
}

.ai-msg.assistant .ai-msg-text {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
  border-radius: 12px 12px 12px 4px;
}

.ai-msg-text.typing {
  display: flex;
  gap: 4px;
  padding: 14px 16px;
}

.ai-msg-text.typing .dot {
  width: 6px;
  height: 6px;
  background: var(--el-text-color-placeholder);
  border-radius: 50%;
  animation: typing 1.4s infinite;
}

.ai-msg-text.typing .dot:nth-child(2) { animation-delay: 0.2s; }
.ai-msg-text.typing .dot:nth-child(3) { animation-delay: 0.4s; }

@keyframes typing {
  0%, 60%, 100% { transform: translateY(0); }
  30% { transform: translateY(-4px); }
}

.ai-widget-footer {
  display: flex;
  gap: 8px;
  padding: 12px;
  border-top: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
}

.ai-input {
  flex: 1;
  padding: 10px 14px;
  border: 1px solid var(--el-border-color);
  border-radius: 20px;
  font-size: 13px;
  outline: none;
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  transition: border-color 0.2s;
}

.ai-input:focus {
  border-color: var(--el-color-primary);
}

.ai-input::placeholder {
  color: var(--el-text-color-placeholder);
}

.ai-send-btn {
  width: 38px;
  height: 38px;
  border: none;
  background: var(--el-color-primary);
  color: #fff;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  flex-shrink: 0;
}

.ai-send-btn:hover:not(:disabled) {
  background: var(--el-color-primary-dark-2);
}

.ai-send-btn:disabled {
  background: var(--el-fill-color-dark);
  color: var(--el-text-color-placeholder);
  cursor: not-allowed;
}

@media (max-width: 768px) {
  .aside { position: fixed; left: -160px; top: 0; bottom: 0; z-index: 1000; transition: left 0.3s; }
  .aside.mobile-visible { left: 0; }
  .mobile-overlay { display: block; position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0, 0, 0, 0.5); z-index: 999; }
  .user-dropdown .username { display: none; }
  .main { padding: 10px; }
  .tabs-wrapper { max-width: 180px; }
  
  .ai-widget {
    width: calc(100vw - 20px);
    max-width: 400px;
    height: 60vh;
    max-height: 500px;
    left: 10px !important;
    right: 10px;
    bottom: 10px !important;
    top: auto !important;
  }
  
  .ai-widget-header {
    padding: 10px 12px;
  }
  
  .ai-widget-footer {
    padding: 10px;
  }
  
  .ai-input {
    padding: 8px 12px;
  }
  
  .ai-send-btn {
    width: 34px;
    height: 34px;
  }
}
</style>
