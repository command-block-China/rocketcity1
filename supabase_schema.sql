-- ============================================
-- 火箭冰城 - Supabase 数据库建表脚本
-- 在 Supabase 控制台 → SQL Editor 里执行这段代码
-- ============================================

-- 用户表
CREATE TABLE IF NOT EXISTS users (
  username TEXT PRIMARY KEY,
  password TEXT NOT NULL,
  role TEXT DEFAULT 'user',
  coins INTEGER DEFAULT 500,
  banned BOOLEAN DEFAULT false
);

-- 蓝图表
CREATE TABLE IF NOT EXISTS blueprints (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price INTEGER DEFAULT 0,
  desc TEXT DEFAULT '',
  author TEXT REFERENCES users(username),
  fileName TEXT DEFAULT '',
  fileContent TEXT DEFAULT '',
  status TEXT DEFAULT 'pending',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 订单表
CREATE TABLE IF NOT EXISTS orders (
  id BIGINT PRIMARY KEY,
  userId TEXT REFERENCES users(username),
  item TEXT NOT NULL,
  price INTEGER DEFAULT 0,
  status TEXT DEFAULT 'pending',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 插入默认管理员账号
INSERT INTO users (username, password, role, coins, banned)
VALUES ('admin', 'admin123', 'admin', 99999, false)
ON CONFLICT (username) DO NOTHING;

-- 启用行级安全（可选，默认关闭方便使用）
-- ALTER TABLE users ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE blueprints ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
