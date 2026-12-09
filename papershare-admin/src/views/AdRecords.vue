<template>
  <div class="ad-records-page">
    <div class="page-header">
      <h2>广告观看记录</h2>
      <p>用户观看广告的详细记录和统计</p>
    </div>

    <!-- 统计卡片 -->
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-icon today">TV</div>
        <div class="stat-content">
          <div class="stat-number">{{ stats.today_views }}</div>
          <div class="stat-label">今日观看</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon total">统计</div>
        <div class="stat-content">
          <div class="stat-number">{{ stats.total_views }}</div>
          <div class="stat-label">总观看次数</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon users">用户</div>
        <div class="stat-content">
          <div class="stat-number">{{ stats.today_users }}</div>
          <div class="stat-label">今日观看用户</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon points">积分</div>
        <div class="stat-content">
          <div class="stat-number">{{ stats.total_points_given }}</div>
          <div class="stat-label">总发放积分</div>
        </div>
      </div>
    </div>

    <!-- 筛选器 -->
    <div class="filters">
      <el-input
        v-model="filters.userId"
        placeholder="用户ID"
        style="width: 200px"
        clearable
      />
      <el-button type="primary" @click="loadRecords">搜索</el-button>
      <el-button @click="resetFilters">重置</el-button>
    </div>

    <!-- 记录表格 -->
    <div class="table-container">
      <el-table :data="records" v-loading="loading" stripe>
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="username" label="用户名" width="120" />
        <el-table-column prop="user_id" label="用户ID" width="100" />
        <el-table-column prop="ad_type" label="广告类型" width="120">
          <template #default="{ row }">
            <el-tag v-if="row.ad_type === 'reward_video'" type="success">激励视频</el-tag>
            <el-tag v-else>{{ row.ad_type }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="points_earned" label="获得积分" width="100">
          <template #default="{ row }">
            <span class="points-text">+{{ row.points_earned }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="ip_address" label="IP地址" width="140" />
        <el-table-column prop="user_agent" label="用户代理" min-width="200" show-overflow-tooltip />
        <el-table-column prop="created_at" label="观看时间" width="180">
          <template #default="{ row }">
            {{ formatDateTime(row.created_at) }}
          </template>
        </el-table-column>
      </el-table>

      <!-- 分页 -->
      <div class="pagination">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.size"
          :page-sizes="[20, 50, 100]"
          :total="pagination.total"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="loadRecords"
          @current-change="loadRecords"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { adminApi } from '../api'

const loading = ref(false)
const records = ref([])
const stats = ref({
  today_views: 0,
  total_views: 0,
  today_users: 0,
  total_points_given: 0
})

const filters = ref({
  userId: ''
})

const pagination = ref({
  page: 1,
  size: 20,
  total: 0
})

const formatDateTime = (dateStr) => {
  if (!dateStr) return '未知时间'
  
  try {
    const date = new Date(dateStr)
    if (isNaN(date.getTime())) {
      return '时间格式错误'
    }
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
  } catch (error) {
    console.error('时间格式化错误:', error, dateStr)
    return '时间解析失败'
  }
}

const loadStats = async () => {
  try {
    const data = await adminApi.getAdStats()
    stats.value = data
  } catch (e) {
    console.error('Failed to load ad stats:', e)
  }
}

const loadRecords = async () => {
  loading.value = true
  try {
    const skip = (pagination.value.page - 1) * pagination.value.size
    const params = {
      skip,
      limit: pagination.value.size
    }
    
    if (filters.value.userId) {
      params.user_id = parseInt(filters.value.userId)
    }
    
    const data = await adminApi.getAdRecords(params)
    records.value = data
    
    // 这里应该从API返回总数，暂时设置一个估算值
    if (data.length === pagination.value.size) {
      pagination.value.total = (pagination.value.page + 1) * pagination.value.size
    } else {
      pagination.value.total = skip + data.length
    }
  } catch (e) {
    console.error('Failed to load ad records:', e)
    ElMessage.error('加载记录失败')
  } finally {
    loading.value = false
  }
}

const resetFilters = () => {
  filters.value.userId = ''
  pagination.value.page = 1
  loadRecords()
}

onMounted(() => {
  loadStats()
  loadRecords()
})
</script>

<style scoped>
.ad-records-page {
  padding: 24px;
}

.page-header {
  margin-bottom: 24px;
}

.page-header h2 {
  margin: 0 0 8px 0;
  color: var(--el-text-color-primary);
}

.page-header p {
  margin: 0;
  color: var(--el-text-color-secondary);
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px;
  margin-bottom: 24px;
}

.stat-card {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  padding: 20px;
  display: flex;
  align-items: center;
  gap: 16px;
}

.stat-icon {
  width: 48px;
  height: 48px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 600;
  color: #666;
}

.stat-icon.today { background: #e3f2fd; }
.stat-icon.total { background: #f3e5f5; }
.stat-icon.users { background: #e8f5e8; }
.stat-icon.points { background: #fff3e0; }

.stat-content {
  flex: 1;
}

.stat-number {
  font-size: 24px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 4px;
}

.stat-label {
  font-size: 14px;
  color: var(--el-text-color-secondary);
}

.filters {
  display: flex;
  gap: 12px;
  margin-bottom: 24px;
  align-items: center;
}

.table-container {
  background: var(--el-bg-color);
  border-radius: 8px;
  overflow: hidden;
}

.points-text {
  color: #f56c6c;
  font-weight: 600;
}

.pagination {
  padding: 16px;
  display: flex;
  justify-content: center;
}
</style>