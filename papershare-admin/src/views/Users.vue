<template>
  <div class="users-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>用户管理</span>
          <el-input v-model="keyword" placeholder="搜索用户名/邮箱" style="width: 200px" size="small" @keyup.enter="loadUsers" clearable>
            <template #append>
              <el-button @click="loadUsers" size="small"><el-icon><Search /></el-icon></el-button>
            </template>
          </el-input>
        </div>
      </template>
      
      <el-table :data="users" v-loading="loading" stripe>
        <el-table-column prop="id" label="ID" width="70" />
        <el-table-column label="头像" width="60">
          <template #default="{ row }">
            <el-avatar :src="row.avatar || defaultAvatar" :size="36" />
          </template>
        </el-table-column>
        <el-table-column prop="username" label="用户名" min-width="120">
          <template #default="{ row }">
            <div style="display: flex; align-items: center; gap: 6px;">
              <span>{{ row.username }}</span>
              <el-tooltip v-if="row.openid" content="已绑定微信" placement="top">
                <svg viewBox="0 0 1024 1024" width="16" height="16" style="fill: #07c160; flex-shrink: 0;">
                  <path d="M664.250054 368.541681c10.015098 0 19.892049 0.732687 29.67281 1.795902-26.647917-122.810047-159.358451-214.077703-310.826188-214.077703-169.353083 0-308.085774 114.232694-308.085774 259.274068 0 83.708494 46.165436 152.460344 123.281791 205.78483l-30.80868 91.730191 107.688651-53.455469c38.558178 7.53665 69.459978 15.308661 107.924012 15.308661 9.66308 0 19.230993-0.470721 28.752858-1.225921-6.025227-20.36584-9.521864-41.723264-9.521864-63.862493C402.328693 476.632491 517.908058 368.541681 664.250054 368.541681zM498.62897 285.87389c23.200398 0 38.557154 15.120372 38.557154 38.061874 0 22.846334-15.356756 38.156018-38.557154 38.156018-23.107277 0-46.260603-15.309684-46.260603-38.156018C452.368366 300.994262 475.522716 285.87389 498.62897 285.87389zM283.016307 362.090758c-23.107277 0-46.402843-15.309684-46.402843-38.156018 0-22.941502 23.295566-38.061874 46.402843-38.061874 23.081695 0 38.46301 15.120372 38.46301 38.061874C321.479317 346.782098 306.098002 362.090758 283.016307 362.090758zM945.448458 606.151333c0-121.888048-123.258255-221.236753-261.683954-221.236753-146.57838 0-262.015505 99.348706-262.015505 221.236753 0 122.06508 115.437126 221.200938 262.015505 221.200938 30.66644 0 61.617359-7.609305 92.423993-15.262612l84.513836 45.786813-23.178909-76.17082C899.379213 735.776599 945.448458 674.90216 945.448458 606.151333zM598.803483 567.994292c-15.332197 0-30.807656-15.096836-30.807656-30.501688 0-15.190981 15.47546-30.477129 30.807656-30.477129 23.295566 0 38.558178 15.286148 38.558178 30.477129C637.361661 552.897456 622.099049 567.994292 598.803483 567.994292zM768.25071 567.994292c-15.213493 0-30.594809-15.096836-30.594809-30.501688 0-15.190981 15.381315-30.477129 30.594809-30.477129 23.107277 0 38.558178 15.286148 38.558178 30.477129C806.808888 552.897456 791.357987 567.994292 768.25071 567.994292z"></path>
                </svg>
              </el-tooltip>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="email" label="邮箱" min-width="160" show-overflow-tooltip />
        <el-table-column prop="openid" label="微信OpenID" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            <span v-if="row.openid" style="font-family: monospace; font-size: 12px;">{{ row.openid }}</span>
            <el-tag v-else type="info" size="small">未绑定</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="points" label="积分" width="80" align="center">
          <template #default="{ row }">
            <el-tag type="warning">{{ row.points }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="row.is_active ? 'success' : 'danger'">
              {{ row.is_active ? '正常' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="角色" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="row.is_admin ? 'primary' : 'info'">
              {{ row.is_admin ? '管理员' : '用户' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="130" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-popconfirm title="确定删除该用户？" @confirm="handleDelete(row.id)">
              <template #reference>
                <el-button link type="danger">删除</el-button>
              </template>
            </el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
      
      <el-pagination
        v-model:current-page="page"
        :page-size="pageSize"
        :total="total"
        layout="total, prev, pager, next"
        @current-change="loadUsers"
        size="small"
        style="margin-top: 12px; justify-content: flex-end;"
      />
    </el-card>
    
    <!-- 编辑弹窗 -->
    <el-dialog v-model="editVisible" title="编辑用户" width="360px">
      <el-form :model="editForm" label-width="70px" size="small">
        <el-form-item label="积分">
          <el-input-number v-model="editForm.points" :min="0" style="width: 100%" />
        </el-form-item>
        <el-form-item label="状态">
          <el-switch v-model="editForm.is_active" active-text="正常" inactive-text="禁用" />
        </el-form-item>
        <el-form-item label="管理员">
          <el-switch v-model="editForm.is_admin" active-text="是" inactive-text="否" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button size="small" @click="editVisible = false">取消</el-button>
        <el-button type="primary" size="small" @click="handleSave" :loading="saving">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Search } from '@element-plus/icons-vue'
import { adminApi } from '../api'
import logoImg from '../assets/logo.png'

const defaultAvatar = logoImg
const loading = ref(false)
const saving = ref(false)
const users = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = 20
const keyword = ref('')

const editVisible = ref(false)
const editForm = ref({ id: 0, points: 0, is_active: true, is_admin: false })

const loadUsers = async () => {
  loading.value = true
  try {
    const res = await adminApi.getUsers({ page: page.value, page_size: pageSize, keyword: keyword.value })
    users.value = res.items
    total.value = res.total
  } catch (e) {}
  loading.value = false
}

const openEdit = (row) => {
  editForm.value = { id: row.id, points: row.points, is_active: row.is_active, is_admin: row.is_admin }
  editVisible.value = true
}

const handleSave = async () => {
  saving.value = true
  try {
    await adminApi.updateUser(editForm.value.id, editForm.value)
    ElMessage.success('保存成功')
    editVisible.value = false
    loadUsers()
  } catch (e) {}
  saving.value = false
}

const handleDelete = async (id) => {
  try {
    await adminApi.deleteUser(id)
    ElMessage.success('删除成功')
    loadUsers()
  } catch (e) {}
}

onMounted(loadUsers)
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

@media (max-width: 768px) {
  .card-header {
    flex-direction: column;
    align-items: stretch;
  }
  .card-header .el-input {
    width: 100% !important;
  }
  :deep(.el-table) {
    font-size: 13px;
  }
  :deep(.el-dialog) {
    width: 90% !important;
    max-width: 400px;
  }
}
</style>
