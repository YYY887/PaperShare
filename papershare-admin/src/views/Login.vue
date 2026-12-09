<template>
  <div class="login-page">
    <!-- 日夜切换按钮 -->
    <div class="theme-toggle">
      <el-button circle @click="toggleDark()">
        <el-icon :size="18">
          <Moon v-if="!isDark" />
          <Sunny v-else />
        </el-icon>
      </el-button>
    </div>

    <!-- 左侧品牌区 -->
    <div class="brand-side">
      <div class="brand-content">
        <img :src="logoImg" alt="logo" class="logo" />
        <h1 class="brand-name">资料共享平台</h1>
        <p class="brand-desc">高效管理，轻松运营</p>
      </div>
      <div class="brand-footer">
        <p>© 2026 PaperShare Admin</p>
      </div>
    </div>
    
    <!-- 右侧表单区 -->
    <div class="form-side">
      <div class="form-container">
        <div class="form-header">
          <h2>管理员登录</h2>
          <p>请输入您的账号信息</p>
        </div>
        
        <el-form :model="form" @submit.prevent="handleLogin" class="login-form">
          <el-form-item>
            <el-input 
              v-model="form.username" 
              placeholder="用户名" 
              prefix-icon="User" 
              size="large"
              clearable
            />
          </el-form-item>
          <el-form-item>
            <el-input 
              v-model="form.password" 
              type="password" 
              placeholder="密码" 
              prefix-icon="Lock" 
              size="large" 
              show-password
              @keyup.enter="handleLogin"
            />
          </el-form-item>
          <el-button 
            type="primary" 
            size="large" 
            :loading="loading" 
            @click="handleLogin" 
            class="login-btn"
          >
            登 录
          </el-button>
        </el-form>
        
        <div class="form-tips">
          <el-icon><InfoFilled /></el-icon>
          <span>仅限管理员账号登录</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useDark, useToggle } from '@vueuse/core'
import { authApi } from '../api'
import logoImg from '../assets/logo.png'

const isDark = useDark()
const toggleDark = useToggle(isDark)

const router = useRouter()
const loading = ref(false)
const form = ref({ username: '', password: '' })

const handleLogin = async () => {
  if (!form.value.username || !form.value.password) {
    return ElMessage.warning('请输入用户名和密码')
  }
  loading.value = true
  try {
    const res = await authApi.login(form.value)
    if (!res.user.is_admin) {
      return ElMessage.error('您不是管理员')
    }
    localStorage.setItem('admin_token', res.access_token)
    localStorage.setItem('admin_user', JSON.stringify(res.user))
    ElMessage.success('登录成功')
    router.push('/')
  } catch (e) {
    console.error(e)
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  position: relative;
}

.theme-toggle {
  position: absolute;
  top: 20px;
  right: 20px;
  z-index: 10;
}

/* 左侧品牌区 */
.brand-side {
  width: 45%;
  background: var(--el-fill-color-light);
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  position: relative;
}

.brand-content {
  text-align: center;
}

.logo {
  width: 300px;
  height: 300px;
  margin-bottom: 32px;
  animation: float 3s ease-in-out infinite;
}

@keyframes float {
  0%, 100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-30px);
  }
}

.brand-name {
  font-size: 32px;
  font-weight: 700;
  color: var(--el-text-color-primary);
  margin: 0 0 12px 0;
}

.brand-desc {
  font-size: 16px;
  color: var(--el-text-color-secondary);
  margin: 0;
}

.brand-footer {
  position: absolute;
  bottom: 40px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

/* 右侧表单区 */
.form-side {
  flex: 1;
  display: flex;
  justify-content: center;
  align-items: center;
  background: var(--el-bg-color);
}

.form-container {
  width: 380px;
  padding: 40px;
}

.form-header {
  margin-bottom: 40px;
}

.form-header h2 {
  font-size: 28px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin: 0 0 8px 0;
}

.form-header p {
  font-size: 14px;
  color: var(--el-text-color-secondary);
  margin: 0;
}

.login-form :deep(.el-input__wrapper) {
  padding: 4px 15px;
  border-radius: 8px;
}

.login-form :deep(.el-form-item) {
  margin-bottom: 24px;
}

.login-btn {
  width: 100%;
  height: 48px;
  font-size: 16px;
  border-radius: 8px;
  margin-top: 8px;
}

.form-tips {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 32px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  gap: 6px;
}

/* 响应式 */
@media (max-width: 768px) {
  .brand-side {
    display: none;
  }
  .form-side {
    padding: 20px;
  }
  .form-container {
    width: 100%;
    max-width: 380px;
  }
}
</style>
