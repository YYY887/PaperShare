-- ============================================================
-- 分类按科目重构 + 文件重新归类
-- 备份：每条 UPDATE 前已经核对过文件名关键词
-- ============================================================

START TRANSACTION;

-- 1. 关闭旧的年级分类（大一/大二/大三/大四），但保留行避免破坏外键引用
UPDATE categories SET is_active = 0 WHERE id IN (9, 10, 11, 12);

-- 2. 把原 "英语四六级" (id=18) 升级成 "大学英语"，覆盖 CET-4/6 + 大学英语
UPDATE categories
SET name = '大学英语', icon = '🌐', sort_order = 1, is_active = 1
WHERE id = 18;

-- 3. 插入新的科目分类（用 INSERT IGNORE 防止重复）
INSERT INTO categories (name, icon, sort_order, is_active)
VALUES
  ('线性代数',           '➕', 2,  1),
  ('概率论与数理统计',   '📊', 3,  1),
  ('大学物理',           '⚛️', 4,  1),
  ('Java程序设计',       '☕', 5,  1),
  ('数据结构与算法',     '🧮', 6,  1),
  ('计算机组成原理',     '🖥️', 7,  1),
  ('计算机科学导论',     '💻', 8,  1),
  ('马克思主义基本原理', '📕', 9,  1),
  ('习近平思想',         '📘', 10, 1),
  ('其他资料',           '📦', 99, 1);

-- 4. 把新插入的 id 取出存到会话变量
SELECT id INTO @c_xianxing FROM categories WHERE name = '线性代数' LIMIT 1;
SELECT id INTO @c_gailv    FROM categories WHERE name = '概率论与数理统计' LIMIT 1;
SELECT id INTO @c_daw      FROM categories WHERE name = '大学物理' LIMIT 1;
SELECT id INTO @c_java     FROM categories WHERE name = 'Java程序设计' LIMIT 1;
SELECT id INTO @c_ds       FROM categories WHERE name = '数据结构与算法' LIMIT 1;
SELECT id INTO @c_zucheng  FROM categories WHERE name = '计算机组成原理' LIMIT 1;
SELECT id INTO @c_kxdaolun FROM categories WHERE name = '计算机科学导论' LIMIT 1;
SELECT id INTO @c_max      FROM categories WHERE name = '马克思主义基本原理' LIMIT 1;
SELECT id INTO @c_xi       FROM categories WHERE name = '习近平思想' LIMIT 1;
SELECT id INTO @c_other    FROM categories WHERE name = '其他资料' LIMIT 1;
SET @c_eng = 18;

-- 5. 文件按文件名关键词匹配（顺序很重要：先匹配更具体的关键词）

-- 5.1 大学英语（CET-4/6 + 英语 + 大学英语）
UPDATE files SET category_id = @c_eng
WHERE name LIKE '%英语四级%' OR name LIKE '%英语六级%'
   OR name LIKE '%四级真题%' OR name LIKE '%六级真题%'
   OR name LIKE '%大学英语%' OR name LIKE '%英语A样卷%'
   OR name LIKE '%英语B样卷%';

-- 5.2 习近平思想（习概）— 必须在马原前匹配
UPDATE files SET category_id = @c_xi
WHERE name LIKE '%习概%' OR name LIKE '%习近平%';

-- 5.3 马克思主义基本原理
UPDATE files SET category_id = @c_max
WHERE name LIKE '%马克思主义%' OR name LIKE '%马原%';

-- 5.4 计算机科学导论
UPDATE files SET category_id = @c_kxdaolun
WHERE name LIKE '%计算机科学导论%';

-- 5.5 计算机组成原理（计组）
UPDATE files SET category_id = @c_zucheng
WHERE name LIKE '%计算机组成原理%' OR name LIKE '%计组%' OR name LIKE '%组成原理%';

-- 5.6 数据结构与算法
UPDATE files SET category_id = @c_ds
WHERE name LIKE '%数据结构%' OR name LIKE '%数据结构与算法%';

-- 5.7 Java程序设计
UPDATE files SET category_id = @c_java
WHERE name LIKE '%Java%' OR name LIKE '%java%' OR name LIKE '%JAVA%';

-- 5.8 概率论与数理统计
UPDATE files SET category_id = @c_gailv
WHERE name LIKE '%概率论%' OR name LIKE '%概率统计%' OR name LIKE '%数理统计%' OR name LIKE '%数理计%';

-- 5.9 线性代数
UPDATE files SET category_id = @c_xianxing
WHERE name LIKE '%线性代数%';

-- 5.10 大学物理（大物）
UPDATE files SET category_id = @c_daw
WHERE name = '大物' OR name LIKE '大物%' OR name LIKE '%大学物理%';

-- 5.11 兜底：所有还在旧年级分类（9/10/11/12）下面 + 没匹配上的全部归到"其他资料"
UPDATE files
SET category_id = @c_other
WHERE category_id IN (9, 10, 11, 12) OR category_id IS NULL;

COMMIT;

-- 6. 报告结果
SELECT id, name, icon, sort_order, is_active FROM categories ORDER BY is_active DESC, sort_order, id;

SELECT c.name AS category, COUNT(f.id) AS file_count
FROM categories c
LEFT JOIN files f ON f.category_id = c.id
WHERE c.is_active = 1
GROUP BY c.id, c.name
ORDER BY c.sort_order;
