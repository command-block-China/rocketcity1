const express = require('express');
const cors = require('cors');
const serverless = require('serverless-http');
const { createClient } = require('@supabase/supabase-js');

const app = express();

// ========== Supabase 数据库配置（部署时在 Netlify 环境变量里设置） ==========
const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// ========== 数据操作函数（替换原来的文件读写） ==========

// 获取全部数据
async function getAllData() {
    const { data: users } = await supabase.from('users').select('*');
    const { data: blueprints } = await supabase.from('blueprints').select('*');
    const { data: orders } = await supabase.from('orders').select('*');
    return {
        users: users || [],
        communityBlueprints: blueprints || [],
        orders: orders || []
    };
}

// ========== API 路由 ==========

// 获取全部数据
app.get('/api/data', async (req, res) => {
    const data = await getAllData();
    res.json({
        users: data.users.map(u => ({ username: u.username, role: u.role, coins: u.coins, banned: u.banned })),
        communityBlueprints: data.communityBlueprints.map(b => ({
            id: b.id, name: b.name, price: b.price, desc: b.desc,
            author: b.author, status: b.status, fileName: b.fileName
        })),
        orders: data.orders
    });
});

// 用户登录
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    const { data: users } = await supabase.from('users').select('*').eq('username', username).eq('password', password);
    const user = users && users[0];
    if (user) {
        if (user.banned) return res.json({ success: false, message: '该账号已被封禁' });
        res.json({
            success: true,
            user: { username: user.username, role: user.role, coins: user.coins }
        });
    } else {
        res.json({ success: false, message: '用户名或密码错误' });
    }
});

// 用户注册
app.post('/api/register', async (req, res) => {
    const { username, password } = req.body;
    const { data: existUsers } = await supabase.from('users').select('*').eq('username', username);
    if (existUsers && existUsers.length > 0) {
        return res.json({ success: false, message: '用户名已存在' });
    }
    const role = password === 'admin' ? 'admin' : 'user';
    const newUser = { username, password, role, coins: 500, banned: false };
    const { error } = await supabase.from('users').insert([newUser]);
    if (error) return res.json({ success: false, message: '注册失败' });
    res.json({
        success: true,
        user: { username: newUser.username, role: newUser.role, coins: newUser.coins },
        message: role === 'admin' ? '🎉 注册成功！' : '注册成功！赠送500燃料币'
    });
});

// 获取用户信息
app.get('/api/user/:username', async (req, res) => {
    const { data: users } = await supabase.from('users').select('*').eq('username', req.params.username);
    const user = users && users[0];
    if (user) {
        res.json({ username: user.username, role: user.role, coins: user.coins, banned: user.banned });
    } else {
        res.status(404).json({ error: '用户不存在' });
    }
});

// 更新用户金币
app.post('/api/user/:username/coins', async (req, res) => {
    const { coins } = req.body;
    const { error } = await supabase.from('users').update({ coins }).eq('username', req.params.username);
    if (error) return res.status(404).json({ success: false, error: '用户不存在' });
    res.json({ success: true });
});

// 获取蓝图列表（已通过）
app.get('/api/blueprints', async (req, res) => {
    const { data } = await supabase.from('blueprints').select('*').eq('status', 'approved');
    res.json(data || []);
});

// 获取待审核蓝图
app.get('/api/blueprints/pending', async (req, res) => {
    const { data } = await supabase.from('blueprints').select('*').eq('status', 'pending');
    res.json(data || []);
});

// 上传蓝图
app.post('/api/blueprints', async (req, res) => {
    const { name, price, desc, author, fileName, fileContent } = req.body;
    const newBlueprint = {
        id: Date.now().toString(),
        name, price: price || 0, desc: desc || '',
        author, fileName: fileName || '', fileContent: fileContent || '',
        status: 'pending'
    };
    const { error } = await supabase.from('blueprints').insert([newBlueprint]);
    if (error) return res.json({ success: false, message: '上传失败' });
    res.json({ success: true, message: '蓝图已提交，等待审核！', blueprint: newBlueprint });
});

// 下载蓝图
app.get('/api/blueprints/:id/download', async (req, res) => {
    const { data: blueprints } = await supabase.from('blueprints').select('*').eq('id', req.params.id);
    const bp = blueprints && blueprints[0];
    if (bp && bp.fileContent) {
        res.setHeader('Content-Type', 'text/plain');
        res.setHeader('Content-Disposition', `attachment; filename="${bp.fileName || bp.name + '.txt'}"`);
        res.send(bp.fileContent);
    } else {
        res.status(404).json({ error: '蓝图不存在' });
    }
});

// 审核通过
app.post('/api/blueprints/:id/approve', async (req, res) => {
    const { error } = await supabase.from('blueprints').update({ status: 'approved' }).eq('id', req.params.id);
    if (error) return res.status(404).json({ success: false, error: '蓝图不存在' });
    res.json({ success: true, message: '蓝图已通过审核！' });
});

// 驳回蓝图
app.post('/api/blueprints/:id/reject', async (req, res) => {
    const { error } = await supabase.from('blueprints').delete().eq('id', req.params.id);
    if (error) return res.status(404).json({ success: false, error: '蓝图不存在' });
    res.json({ success: true, message: '蓝图已驳回' });
});

// 获取订单列表
app.get('/api/orders', async (req, res) => {
    const { data } = await supabase.from('orders').select('*').order('id', { ascending: false });
    res.json(data || []);
});

// 创建订单
app.post('/api/orders', async (req, res) => {
    const { userId, item, price } = req.body;
    const newOrder = {
        id: Date.now(),
        userId, item, price,
        status: 'pending'
    };
    const { error } = await supabase.from('orders').insert([newOrder]);
    if (error) return res.json({ success: false, message: '创建订单失败' });
    res.json({ success: true, order: newOrder });
});

// 接受订单
app.post('/api/orders/:id/accept', async (req, res) => {
    const { error } = await supabase.from('orders').update({ status: 'completed' }).eq('id', req.params.id);
    if (error) return res.status(404).json({ success: false, error: '订单不存在' });
    res.json({ success: true, message: '订单已接受！' });
});

// 获取成员列表
app.get('/api/members', async (req, res) => {
    const { data: users } = await supabase.from('users').select('*');
    const { data: blueprints } = await supabase.from('blueprints').select('*');
    const members = (users || []).map(user => {
        const count = (blueprints || []).filter(b => b.author === user.username).length;
        return {
            username: user.username,
            role: user.role,
            coins: user.coins,
            banned: user.banned,
            blueprintCount: count
        };
    });
    res.json(members);
});

// 封号
app.post('/api/members/:username/ban', async (req, res) => {
    const { error } = await supabase.from('users').update({ banned: true }).eq('username', req.params.username);
    if (error) return res.status(404).json({ success: false, error: '用户不存在' });
    res.json({ success: true, message: `${req.params.username} 已封号` });
});

// 解封
app.post('/api/members/:username/unban', async (req, res) => {
    const { error } = await supabase.from('users').update({ banned: false }).eq('username', req.params.username);
    if (error) return res.status(404).json({ success: false, error: '用户不存在' });
    res.json({ success: true, message: `${req.params.username} 已解封` });
});

// 实时同步轮询端点
app.get('/api/sync', async (req, res) => {
    const data = await getAllData();
    res.json({
        timestamp: Date.now(),
        users: data.users.length,
        blueprints: data.communityBlueprints.length,
        orders: data.orders.length
    });
});

// 导出为 Netlify Function
module.exports.handler = serverless(app);
