<template>
  <div class="team-recruits-page">
    <div class="page-header">
      <h2>团队招募管理</h2>
      <div class="header-right">
        <div class="filters">
          <el-select v-model="status" placeholder="状态筛选" clearable style="width: 120px" @change="loadRecruits">
            <el-option label="全部" value="" />
            <el-option label="待审核" value="pending" />
            <el-option label="已通过" value="approved" />
            <el-option label="已拒绝" value="rejected" />
          </el-select>
          <el-input v-model="keyword" placeholder="搜索标题" style="width: 200px" @keyup.enter="loadRecruits" clearable>
            <template #append>
              <el-button @click="loadRecruits"><el-icon><Search /></el-icon></el-button>
            </template>
          </el-input>
        </div>
      </div>
    </div>

    <el-table :data="recruits" v-loading="loading" stripe>
      <el-table-column prop="id" label="ID" width="70" />
      <el-table-column prop="title" label="标题" min-width="200" show-overflow-tooltip />
      <el-table-column prop="username" label="发布者" width="120" />
      <el-table-column prop="view_count" label="浏览" width="80" />
      <el-table-column label="有效期" width="100">
        <template #default="{ row }">{{ row.expire_days }} 天</template>
      </el-table-column>
      <el-table-column label="状态" width="120">
        <template #default="{ row }">
          <el-tag :type="statusType(row.status)" size="small">{{ statusText(row.status) }}</el-tag>
          <el-tag v-if="row.reviewed_by_ai" size="small" type="warning" class="ai-tag">AI</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="发布时间" width="170">
        <template #default="{ row }">{{ formatDate(row.created_at) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="260" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="viewDetail(row)">查看</el-button>
          <template v-if="row.status === 'pending'">
            <el-button link type="success" @click="handleReview(row.id, 'approved')">通过</el-button>
            <el-button link type="warning" @click="handleReview(row.id, 'rejected', row)">拒绝</el-button>
          </template>
          <el-popconfirm title="确定删除该招募？" @confirm="handleDelete(row.id)">
            <template #reference>
              <el-button link type="danger">删除</el-button>
            </template>
          </el-popconfirm>
        </template>
      </el-table-column>
    </el-table>

    <div class="pagination">
      <el-pagination
        v-model:current-page="currentPage"
        v-model:page-size="pageSize"
        :total="total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        @size-change="loadRecruits"
        @current-change="loadRecruits"
      />
    </div>

    <!-- 详情对话框 -->
    <el-dialog v-model="detailVisible" title="招募详情" width="600px">
      <div v-if="currentRecruit" class="detail-content">
        <div class="detail-item">
          <label>标题：</label>
          <span>{{ currentRecruit.title }}</span>
        </div>
        <div class="detail-item">
          <label>发布者：</label>
          <span>{{ currentRecruit.username }}</span>
        </div>
        <div class="detail-item">
          <label>详细描述：</label>
          <p class="description">{{ currentRecruit.description }}</p>
        </div>
        <div class="detail-item" v-if="currentRecruit.team_advantage">
          <label>团队优势：</label>
          <p class="description">{{ currentRecruit.team_advantage }}</p>
        </div>
        <div class="detail-item" v-if="currentRecruit.qr_code_url">
          <label>微信二维码：</label>
          <el-image :src="currentRecruit.qr_code_url" style="width: 200px; height: 200px" fit="contain" />
        </div>
        <div class="detail-item">
          <label>有效期：</label>
          <span>{{ currentRecruit.expire_days }} 天</span>
        </div>
        <div class="detail-item">
          <label>浏览次数：</label>
          <span>{{ currentRecruit.view_count }}</span>
        </div>
        <div class="detail-item">
          <label>状态：</label>
          <el-tag :type="statusType(currentRecruit.status)" size="small">
            {{ statusText(currentRecruit.status) }}
          </el-tag>
        </div>
        <div class="detail-item" v-if="currentRecruit.reject_reason">
          <label>拒绝原因：</label>
          <p class="reject-reason">{{ currentRecruit.reject_reason }}</p>
        </div>
      </div>
    </el-dialog>

    <!-- 拒绝对话框 -->
    <el-dialog v-model="rejectVisible" title="拒绝原因" width="400px">
      <el-input
        v-model="rejectReason"
        type="textarea"
        :rows="4"
        placeholder="请输入拒绝原因"
      />
      <template #footer>
        <el-button @click="rejectVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmReject">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Search } from '@element-plus/icons-vue'
import api from '../api'

const loading = ref(false)
const recruits = ref([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(20)
const status = ref('')
const keyword = ref('')

const detailVisible = ref(false)
const currentRecruit = ref(null)

const rejectVisible = ref(false)
const rejectReason = ref('')
const rejectId = ref(0)

onMounted(() => {
  loadRecruits()
})

const loadRecruits = async () => {
  loading.value = true
  try {
    const params = {
      skip: (currentPage.value - 1) * pageSize.value,
      limit: pageSize.value
    }
    if (status.value) params.status = status.value
    if (keyword.value) params.keyword = keyword.value

    const res = await api.get('/team-recruits/admin/all', { params })
    recruits.value = res.items
    total.value = res.total
  } catch (error) {
    ElMessage.error(error.response?.data?.detail || '加载失败')
  } finally {
    loading.value = false
  }
}

const viewDetail = (row) => {
  currentRecruit.value = row
  detailVisible.value = true
}

const handleReview = async (id, newStatus, row = null) => {
  if (newStatus === 'rejected') {
    rejectId.value = id
    rejectVisible.value = true
    return
  }

  try {
    await api.put(`/team-recruits/${id}/review`, {
      status: newStatus,
      reject_reason: ''
    })
    ElMessage.success('审核成功')
    loadRecruits()
  } catch (error) {
    ElMessage.error(error.response?.data?.detail || '操作失败')
  }
}

const confirmReject = async () => {
  if (!rejectReason.value.trim()) {
    ElMessage.warning('请输入拒绝原因')
    return
  }

  try {
    await api.put(`/team-recruits/${rejectId.value}/review`, {
      status: 'rejected',
      reject_reason: rejectReason.value
    })
    ElMessage.success('已拒绝')
    rejectVisible.value = false
    rejectReason.value = ''
    loadRecruits()
  } catch (error) {
    ElMessage.error(error.response?.data?.detail || '操作失败')
  }
}

const handleDelete = async (id) => {
  try {
    await api.delete(`/team-recruits/${id}`)
    ElMessage.success('删除成功')
    loadRecruits()
  } catch (error) {
    ElMessage.error(error.response?.data?.detail || '删除失败')
  }
}

const statusType = (status) => {
  const types = {
    pending: 'warning',
    approved: 'success',
    rejected: 'danger'
  }
  return types[status] || 'info'
}

const statusText = (status) => {
  const texts = {
    pending: '待审核',
    approved: '已通过',
    rejected: '已拒绝'
  }
  return texts[status] || status
}

const formatDate = (date) => {
  if (!date) return '-'
  return new Date(date).toLocaleString('zh-CN')
}
</script>

<style scoped>
.team-recruits-page {
  padding: 20px;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.page-header h2 {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
}

.header-right {
  display: flex;
  gap: 16px;
  align-items: center;
}

.filters {
  display: flex;
  gap: 12px;
}

.ai-tag {
  margin-left: 4px;
}

.pagination {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

.detail-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.detail-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.detail-item label {
  font-weight: 600;
  color: #606266;
}

.detail-item .description,
.detail-item .reject-reason {
  margin: 0;
  padding: 12px;
  background: #f5f7fa;
  border-radius: 4px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.detail-item .reject-reason {
  background: #fef0f0;
  color: #f56c6c;
}
</style>
