<template>
  <div class="files-page">
    <div class="page-header">
      <h2>文件管理</h2>
      <div class="header-right">
        <div class="view-toggle">
          <el-button-group>
            <el-button :type="viewMode === 'list' ? 'primary' : ''" @click="viewMode = 'list'" size="small">
              <el-icon><List /></el-icon>
            </el-button>
            <el-button :type="viewMode === 'grid' ? 'primary' : ''" @click="viewMode = 'grid'" size="small">
              <el-icon><Grid /></el-icon>
            </el-button>
          </el-button-group>
        </div>
        <div class="filters">
          <el-select v-model="status" placeholder="状态筛选" clearable style="width: 120px" @change="loadFiles">
            <el-option label="全部" value="" />
            <el-option label="待审核" value="pending" />
            <el-option label="已通过" value="approved" />
            <el-option label="已拒绝" value="rejected" />
          </el-select>
          <el-input v-model="keyword" placeholder="搜索文件名" style="width: 200px" @keyup.enter="loadFiles" clearable>
            <template #append>
              <el-button @click="loadFiles"><el-icon><Search /></el-icon></el-button>
            </template>
          </el-input>
        </div>
      </div>
    </div>

    <!-- 列表视图 -->
    <el-table v-if="viewMode === 'list'" :data="files" v-loading="loading" stripe>
      <el-table-column prop="id" label="ID" width="70" />
      <el-table-column label="预览图" width="84">
        <template #default="{ row }">
          <el-image
            :src="getCoverUrl(row.id, row.updated_at || row.created_at)"
            :preview-src-list="[getCoverUrl(row.id, row.updated_at || row.created_at)]"
            preview-teleported
            fit="cover"
            style="width: 48px; height: 64px; border-radius: 6px; border: 1px solid var(--el-border-color-lighter); background: #fff;"
          >
            <template #error>
              <div style="width: 48px; height: 64px; display: flex; align-items: center; justify-content: center; color: #909399; font-size: 11px; background: var(--el-fill-color-light);">
                无图
              </div>
            </template>
          </el-image>
        </template>
      </el-table-column>
      <el-table-column prop="name" label="文件名" min-width="200" show-overflow-tooltip />
      <el-table-column prop="category" label="分类" width="100">
        <template #default="{ row }">{{ row.category || '未分类' }}</template>
      </el-table-column>
      <el-table-column label="大小" width="100">
        <template #default="{ row }">{{ formatSize(row.file_size) }}</template>
      </el-table-column>
      <el-table-column prop="uploader_name" label="上传者" width="100" />
      <el-table-column prop="download_count" label="下载" width="80" />
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="statusType(row.status)" size="small">{{ statusText(row.status) }}</el-tag>
          <el-tag v-if="row.reviewed_by_ai" size="small" type="warning" class="ai-tag">AI</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="上传时间" width="170">
        <template #default="{ row }">{{ formatDate(row.created_at) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="320" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="previewFile(row)">预览</el-button>
          <el-button
            link
            type="success"
            :loading="previewGenLoadingId === row.id"
            @click="handleGeneratePreview(row)"
          >生成预览</el-button>
          <el-button link type="info" @click="openEditDialog(row)">编辑</el-button>
          <el-button
            link
            type="primary"
            :loading="aiReviewLoadingId === row.id"
            @click="handleAIReview(row)"
          >AI复审</el-button>
          <template v-if="row.status === 'pending'">
            <el-button link type="success" @click="handleReview(row.id, 'approved')">通过</el-button>
            <el-button link type="warning" @click="handleReview(row.id, 'rejected', row)">拒绝</el-button>
          </template>
          <el-popconfirm title="确定删除该文件？" @confirm="handleDelete(row.id)">
            <template #reference>
              <el-button link type="danger">删除</el-button>
            </template>
          </el-popconfirm>
        </template>
      </el-table-column>
    </el-table>

    <!-- 卡片视图 -->
    <div class="files-grid" v-else v-loading="loading">
      <div class="file-card" v-for="item in files" :key="item.id">
        <div class="card-header">
          <div class="file-icon">
            <el-image
              :src="getCoverUrl(item.id, item.updated_at || item.created_at)"
              :preview-src-list="[getCoverUrl(item.id, item.updated_at || item.created_at)]"
              preview-teleported
              fit="cover"
              style="width: 44px; height: 58px; border-radius: 6px;"
            >
              <template #error>
                <el-icon :size="24"><Document /></el-icon>
              </template>
            </el-image>
          </div>
          <div class="status-tags">
            <el-tag :type="statusType(item.status)" size="small">{{ statusText(item.status) }}</el-tag>
            <el-tag v-if="item.reviewed_by_ai" size="small" type="warning" class="ai-tag">AI</el-tag>
          </div>
        </div>
        <div class="card-title">{{ item.name }}</div>
        <div class="card-meta">
          <span>{{ item.category || '未分类' }}</span>
          <span>{{ formatSize(item.file_size) }}</span>
        </div>
        <div class="card-info">
          <div class="info-row">
            <span class="label">上传者</span>
            <span class="value">{{ item.uploader_name }}</span>
          </div>
          <div class="info-row">
            <span class="label">下载次数</span>
            <span class="value">{{ item.download_count }}</span>
          </div>
          <div class="info-row">
            <span class="label">上传时间</span>
            <span class="value">{{ formatDate(item.created_at) }}</span>
          </div>
          <div class="ai-reason" v-if="item.ai_reason">
            <span class="label">AI意见：</span>
            <span class="reason-text">{{ item.ai_reason }}</span>
          </div>
        </div>
        <div class="card-actions">
          <el-button size="small" @click="previewFile(item)">预览</el-button>
          <el-button
            size="small"
            type="success"
            :loading="previewGenLoadingId === item.id"
            @click="handleGeneratePreview(item)"
          >生成预览</el-button>
          <el-button size="small" type="info" @click="openEditDialog(item)">编辑</el-button>
          <el-button
            size="small"
            type="primary"
            :loading="aiReviewLoadingId === item.id"
            @click="handleAIReview(item)"
          >AI复审</el-button>
          <template v-if="item.status === 'pending'">
            <el-button size="small" type="success" @click="handleReview(item.id, 'approved')">通过</el-button>
            <el-button size="small" type="warning" @click="handleReview(item.id, 'rejected', item)">拒绝</el-button>
          </template>
          <el-popconfirm title="确定删除该文件？" @confirm="handleDelete(item.id)">
            <template #reference>
              <el-button size="small" type="danger">删除</el-button>
            </template>
          </el-popconfirm>
        </div>
      </div>
      <div class="empty-tip" v-if="!loading && files.length === 0">暂无文件数据</div>
    </div>

    <el-pagination
      v-if="total > 0"
      v-model:current-page="page"
      :page-size="pageSize"
      :total="total"
      layout="total, prev, pager, next"
      @current-change="loadFiles"
      style="margin-top: 20px; justify-content: flex-end;"
    />

    <!-- 编辑对话框 -->
    <el-dialog v-model="editDialogVisible" title="编辑文件" width="500px">
      <el-form :model="editForm" label-width="80px">
        <el-form-item label="文件名">
          <el-input v-model="editForm.name" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="editForm.description" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="分类">
          <el-select v-model="editForm.category_id" placeholder="选择分类" style="width: 100%">
            <el-option v-for="cat in categories" :key="cat.id" :label="cat.name" :value="cat.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="editForm.status" style="width: 100%">
            <el-option label="待审核" value="pending" />
            <el-option label="已通过" value="approved" />
            <el-option label="已拒绝" value="rejected" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSaveEdit" :loading="saving">保存</el-button>
      </template>
    </el-dialog>

    <!-- AI复审日志弹窗 -->
    <el-dialog v-model="aiLogDialogVisible" title="AI复审日志" width="680px">
      <div class="ai-log-dialog">
        <div class="log-summary">
          <el-tag :type="aiLog.approved === true ? 'success' : aiLog.approved === false ? 'warning' : 'danger'">
            {{ aiLog.approved === true ? 'AI通过并上线' : aiLog.approved === false ? 'AI未通过' : 'AI解析/服务异常' }}
          </el-tag>
          <span class="log-status">当前状态：{{ statusText(aiLog.status) }}</span>
        </div>

        <el-descriptions :column="1" border size="small" class="log-descriptions">
          <el-descriptions-item label="提示">
            {{ aiLog.message || '无' }}
          </el-descriptions-item>
          <el-descriptions-item label="摘要">
            {{ aiLog.summary || '无' }}
          </el-descriptions-item>
          <el-descriptions-item label="奖励积分">
            {{ aiLog.reward_points || 0 }}
          </el-descriptions-item>
        </el-descriptions>

        <div class="log-block">
          <div class="log-title">详细日志 / 报错信息</div>
          <pre>{{ aiLog.log || aiLog.reason || '暂无日志' }}</pre>
        </div>
      </div>
      <template #footer>
        <el-button @click="aiLogDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { List, Grid, Search, Document } from '@element-plus/icons-vue'
import { adminApi } from '../api'

const loading = ref(false)
const files = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = 12
const status = ref('')
const keyword = ref('')
const viewMode = ref('list')

// 编辑相关
const editDialogVisible = ref(false)
const editForm = ref({ id: null, name: '', description: '', category_id: null, status: '' })
const categories = ref([])
const saving = ref(false)
const aiReviewLoadingId = ref(null)
const aiLogDialogVisible = ref(false)
const aiLog = ref({})

const loadFiles = async () => {
  loading.value = true
  try {
    const res = await adminApi.getFiles({ page: page.value, page_size: pageSize, status: status.value, keyword: keyword.value })
    files.value = res.items || []
    total.value = res.total || 0
  } catch (e) {
    console.error('加载文件列表失败:', e)
    files.value = []
    total.value = 0
  }
  loading.value = false
}

const loadCategories = async () => {
  try {
    categories.value = await adminApi.getCategories()
  } catch (e) {
    categories.value = []
  }
}

const openEditDialog = (row) => {
  editForm.value = {
    id: row.id,
    name: row.name,
    description: row.description || '',
    category_id: row.category_id,
    status: row.status
  }
  editDialogVisible.value = true
}

const handleSaveEdit = async () => {
  saving.value = true
  try {
    await adminApi.updateFile(editForm.value.id, {
      name: editForm.value.name,
      description: editForm.value.description,
      category_id: editForm.value.category_id,
      status: editForm.value.status
    })
    ElMessage.success('保存成功')
    editDialogVisible.value = false
    loadFiles()
  } catch (e) {
    console.error('保存失败:', e)
  }
  saving.value = false
}

const handleReview = async (id, reviewStatus, item = null) => {
  let reject_reason = ''
  if (reviewStatus === 'rejected') {
    const defaultReason = item?.reject_reason || ''
    const { value } = await ElMessageBox.prompt('请输入拒绝原因', '拒绝审核', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      inputValue: defaultReason
    }).catch(() => ({ value: null }))
    if (value === null) return
    reject_reason = value
  }
  
  try {
    await adminApi.reviewFile(id, { status: reviewStatus, reject_reason })
    ElMessage.success(reviewStatus === 'approved' ? '已通过' : '已拒绝')
    loadFiles()
  } catch (e) {}
}

const handleAIReview = async (item) => {
  aiReviewLoadingId.value = item.id
  try {
    const res = await adminApi.aiReviewFile(item.id)
    aiLog.value = res || {}
    aiLogDialogVisible.value = true
    if (res?.approved === true) {
      ElMessage.success('AI复审通过，文件已上线')
    } else {
      ElMessage.warning(res?.message || 'AI复审未通过，需人工审核')
    }
    loadFiles()
  } catch (e) {
    aiLog.value = {
      approved: null,
      status: item.status,
      message: 'AI复审请求失败',
      log: e?.response?.data?.detail || e?.message || '未知错误'
    }
    aiLogDialogVisible.value = true
  } finally {
    aiReviewLoadingId.value = null
  }
}

const previewGenLoadingId = ref(null)
const coverVersions = ref({})
const getCoverUrl = (id, fallbackVersion = 0) => {
  const token = localStorage.getItem('admin_token') || ''
  const v = coverVersions.value[id] || fallbackVersion || 0
  return `/api/files/${id}/cover?token=${encodeURIComponent(token)}&v=${encodeURIComponent(v)}`
}

const handleGeneratePreview = async (item) => {
  previewGenLoadingId.value = item.id
  try {
    await adminApi.generateFilePreview(item.id)
    coverVersions.value = { ...coverVersions.value, [item.id]: Date.now() }
    ElMessage.success('预览图已生成并刷新')
  } catch (e) {
    ElMessage.error(e?.response?.data?.detail || '生成预览图失败')
  } finally {
    previewGenLoadingId.value = null
  }
}

const handleDelete = async (id) => {
  try {
    await adminApi.deleteFile(id)
    ElMessage.success('删除成功')
    loadFiles()
  } catch (e) {}
}

const previewFile = (row) => {
  window.open(row.file_url, '_blank')
}

const formatSize = (bytes) => {
  if (!bytes) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return (bytes / Math.pow(k, i)).toFixed(1) + ' ' + sizes[i]
}

const formatDate = (str) => {
  if (!str) return ''
  return new Date(str).toLocaleString('zh-CN')
}

const statusType = (s) => {
  return { pending: 'warning', approved: 'success', rejected: 'danger' }[s] || 'info'
}

const statusText = (s) => {
  return { pending: '待审核', approved: '已通过', rejected: '已拒绝' }[s] || s
}

onMounted(() => {
  loadFiles()
  loadCategories()
})
</script>

<style scoped>
.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
  flex-wrap: wrap;
  gap: 12px;
}
.page-header h2 {
  margin: 0;
  font-size: 20px;
}
.header-right {
  display: flex;
  align-items: center;
  gap: 16px;
}
.view-toggle {
  flex-shrink: 0;
}
.filters {
  display: flex;
  gap: 10px;
}
.files-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
}
.file-card {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  padding: 16px;
  transition: box-shadow 0.2s;
}
.file-card:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}
.file-icon {
  width: 40px;
  height: 40px;
  background: var(--el-fill-color);
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--el-text-color-secondary);
}
.card-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.card-meta {
  display: flex;
  gap: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-bottom: 12px;
}
.card-info {
  border-top: 1px solid var(--el-border-color-lighter);
  padding-top: 12px;
  margin-bottom: 12px;
}
.info-row {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  margin-bottom: 6px;
}
.info-row .label {
  color: var(--el-text-color-secondary);
}
.info-row .value {
  color: var(--el-text-color-primary);
}
.card-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.ai-reason {
  margin-top: 8px;
  padding: 8px 10px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
  font-size: 12px;
}
.ai-reason .label {
  color: var(--el-text-color-secondary);
}
.ai-reason .reason-text {
  color: var(--el-text-color-primary);
}
.status-tags {
  display: flex;
  gap: 4px;
  align-items: center;
}
.ai-tag {
  font-size: 10px;
}
.ai-log-dialog {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.log-summary {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.log-status {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.log-descriptions {
  margin-top: 4px;
}
.log-block {
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  overflow: hidden;
  background: var(--el-fill-color-lighter);
}
.log-title {
  padding: 10px 12px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  border-bottom: 1px solid var(--el-border-color-light);
  background: var(--el-fill-color-light);
}
.log-block pre {
  margin: 0;
  padding: 12px;
  max-height: 320px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 1.7;
}
.empty-tip {
  grid-column: 1 / -1;
  text-align: center;
  color: var(--el-text-color-secondary);
  padding: 60px 0;
}

@media (max-width: 768px) {
  .page-header {
    flex-direction: column;
    align-items: flex-start;
  }
  .header-right {
    width: 100%;
    flex-direction: column;
    align-items: flex-start;
  }
  .filters {
    width: 100%;
    flex-direction: column;
  }
  .filters .el-select,
  .filters .el-input {
    width: 100% !important;
  }
}
</style>
