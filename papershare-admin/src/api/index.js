import axios from 'axios'
import { ElMessage } from 'element-plus'
import router from '../router'

// 根据环境选择 API 地址
// const baseURL = '/api'
const baseURL = '/api'


const api = axios.create({
  baseURL,
  timeout: 10000
})

api.interceptors.request.use(config => {
  const token = localStorage.getItem('admin_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  res => res.data,
  err => {
    if (err.response?.status === 401) {
      localStorage.removeItem('admin_token')
      router.push('/login')
    }
    ElMessage.error(err.response?.data?.detail || '请求失败')
    return Promise.reject(err)
  }
)

export const authApi = {
  login: data => api.post('/auth/login', data)
}

export const adminApi = {
  getStats: () => api.get('/admin/stats'),
  getStatsTrend: (days = 7) => api.get('/admin/stats/trend', { params: { days } }),
  getUsers: params => api.get('/admin/users', { params }),
  updateUser: (id, data) => api.put(`/admin/users/${id}`, data),
  deleteUser: id => api.delete(`/admin/users/${id}`),
  unbanUser: id => api.post(`/admin/users/${id}/unban`),
  getConfigs: () => api.get('/admin/configs'),
  updateConfig: (key, value) => api.put(`/admin/configs/${key}`, { value }),
  initConfigs: () => api.post('/admin/configs/init'),
  getUploadConfigs: () => api.get('/admin/configs/upload'),
  updateUploadConfigs: data => api.put('/admin/configs/upload', data),
  getFiles: params => api.get('/admin/files', { params }),
  updateFile: (id, data) => api.put(`/admin/files/${id}`, data),
  deleteFile: id => api.delete(`/admin/files/${id}`),
  getPendingFiles: params => api.get('/files/pending', { params }),
  reviewFile: (id, data) => api.post(`/files/${id}/review`, data),
  generateFilePreview: id => api.post(`/files/${id}/generate-preview`, null, { timeout: 120000 }),
  aiReviewFile: id => api.post(`/files/${id}/ai-review`, null, { timeout: 120000 }),
  testAIReview: data => api.post('/admin/ai-review/test', data),
  getRanking: (limit = 50) => api.get('/users/ranking', { params: { limit } }),
  getCategories: () => api.get('/categories/'),
  createCategory: data => api.post('/categories/', data),
  updateCategory: (id, data) => api.put(`/categories/${id}`, data),
  deleteCategory: id => api.delete(`/categories/${id}`),
  initCategories: () => api.post('/categories/init'),
  // 下载日志
  getDownloadRanking: (limit = 50) => api.get('/admin/download-logs/ranking', { params: { limit } }),
  getUserDownloads: userId => api.get(`/admin/download-logs/user/${userId}`),
  // 广告相关
  getAdStats: () => api.get('/ads/admin/stats'),
  getAdRecords: params => api.get('/ads/admin/records', { params }),
  // 系统版本检测与一键更新
  checkSystemUpdate: () => api.get('/admin/system/update-check', { timeout: 20000 }),
  deploySystemUpdate: () => api.post('/admin/system/update-deploy', null, { timeout: 180000 }),
  // AI聊天
  aiChat: (message, history = []) => api.post('/admin/ai-chat', { message, history }),
  aiChatWithFile: (formData, message = '') => {
    formData.append('message', message)
    return api.post('/admin/ai-chat/file', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000
    })
  }
}

export default api
