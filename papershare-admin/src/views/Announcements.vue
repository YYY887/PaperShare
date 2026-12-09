<template>
  <div class="page">
    <div class="page-header">
      <h2>公告管理</h2>
      <el-button type="primary" @click="handleAdd">
        <el-icon><Plus /></el-icon>
        新增公告
      </el-button>
    </div>

    <div class="announcements-grid" v-loading="loading">
      <div class="announcement-card" v-for="item in list" :key="item.id">
        <div class="card-header">
          <span class="card-title">{{ item.title }}</span>
          <el-tag :type="item.is_active ? 'success' : 'info'" size="small">
            {{ item.is_active ? '启用' : '禁用' }}
          </el-tag>
        </div>
        <div class="card-content">{{ item.content }}</div>
        <div class="card-footer">
          <span class="card-time">{{ formatDate(item.created_at) }}</span>
          <span class="card-sort">排序: {{ item.sort_order }}</span>
        </div>
        <div class="card-actions">
          <el-button type="primary" size="small" @click="handleEdit(item)">编辑</el-button>
          <el-button :type="item.is_active ? 'warning' : 'success'" size="small" @click="toggleStatus(item)">
            {{ item.is_active ? '禁用' : '启用' }}
          </el-button>
          <el-popconfirm title="确定删除该公告？" @confirm="handleDelete(item.id)">
            <template #reference>
              <el-button type="danger" size="small">删除</el-button>
            </template>
          </el-popconfirm>
        </div>
      </div>
      <div class="empty-tip" v-if="!loading && list.length === 0">暂无公告，点击右上角新增</div>
    </div>

    <el-dialog v-model="dialogVisible" :title="editingId ? '编辑公告' : '新增公告'" class="announcement-dialog">
      <el-form :model="form" label-width="80px">
        <el-form-item label="标题" required>
          <el-input v-model="form.title" placeholder="请输入公告标题" maxlength="100" show-word-limit />
        </el-form-item>
        <el-form-item label="内容" required>
          <el-input v-model="form.content" type="textarea" :rows="6" placeholder="请输入公告内容" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="form.sort_order" :min="0" :max="999" />
          <span style="margin-left: 10px; color: #999; font-size: 12px;">数字越大越靠前</span>
        </el-form-item>
        <el-form-item label="状态">
          <el-switch v-model="form.is_active" active-text="启用" inactive-text="禁用" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit" :loading="submitting">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import api from '../api'

const loading = ref(false)
const submitting = ref(false)
const list = ref([])
const dialogVisible = ref(false)
const editingId = ref(null)
const form = ref({ title: '', content: '', is_active: true, sort_order: 0 })

const formatDate = (date) => date ? new Date(date).toLocaleString('zh-CN') : ''

const loadList = async () => {
  loading.value = true
  try {
    list.value = await api.get('/admin/announcements')
  } catch (e) { console.error(e) }
  loading.value = false
}

const handleAdd = () => {
  editingId.value = null
  form.value = { title: '', content: '', is_active: true, sort_order: 0 }
  dialogVisible.value = true
}

const handleEdit = (row) => {
  editingId.value = row.id
  form.value = { title: row.title, content: row.content, is_active: row.is_active, sort_order: row.sort_order }
  dialogVisible.value = true
}

const handleSubmit = async () => {
  if (!form.value.title.trim()) return ElMessage.warning('请输入公告标题')
  if (!form.value.content.trim()) return ElMessage.warning('请输入公告内容')
  submitting.value = true
  try {
    if (editingId.value) {
      await api.put(`/admin/announcements/${editingId.value}`, form.value)
      ElMessage.success('更新成功')
    } else {
      await api.post('/admin/announcements', form.value)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    loadList()
  } catch (e) { console.error(e) }
  submitting.value = false
}

const toggleStatus = async (row) => {
  try {
    await api.put(`/admin/announcements/${row.id}`, { is_active: !row.is_active })
    ElMessage.success(row.is_active ? '已禁用' : '已启用')
    loadList()
  } catch (e) { console.error(e) }
}

const handleDelete = async (id) => {
  try {
    await api.delete(`/admin/announcements/${id}`)
    ElMessage.success('删除成功')
    loadList()
  } catch (e) { console.error(e) }
}

onMounted(loadList)
</script>

<style scoped>
.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; }
.page-header h2 { margin: 0; font-size: 20px; }
.announcements-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 20px; }
.announcement-card { background: var(--el-bg-color); border-radius: 8px; border: 1px solid var(--el-border-color-light); padding: 16px; transition: box-shadow 0.2s; }
.announcement-card:hover { box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1); }
.card-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.card-title { font-size: 16px; font-weight: 600; color: var(--el-text-color-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; margin-right: 10px; }
.card-content { color: var(--el-text-color-regular); font-size: 14px; line-height: 1.6; margin-bottom: 12px; min-height: 60px; max-height: 100px; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; }
.card-footer { display: flex; justify-content: space-between; font-size: 12px; color: var(--el-text-color-secondary); margin-bottom: 12px; padding-top: 12px; border-top: 1px solid var(--el-border-color-lighter); }
.card-actions { display: flex; gap: 8px; }
.empty-tip { grid-column: 1 / -1; text-align: center; color: var(--el-text-color-secondary); padding: 60px 0; }
html.dark .announcement-card:hover { box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3); }
@media (max-width: 768px) {
  .page-header { flex-direction: column; align-items: flex-start; gap: 12px; }
  .page-header .el-button { width: 100%; }
  .announcements-grid { grid-template-columns: 1fr; }
  .card-actions { flex-wrap: wrap; }
}
:deep(.announcement-dialog) { width: 600px; max-width: 90%; }
</style>
