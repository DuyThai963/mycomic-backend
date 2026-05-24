const express = require('express');
const cors = require('cors');
const axios = require('axios');
require('dotenv').config();
const NodeCache = require('node-cache');

const app = express();
const PORT = process.env.PORT || 5000;
const API_BASE_URL = process.env.OTRUYEN_API_BASE_URL;

// Khởi tạo cache (TTL: 30 phút - 1800 giây)
const cache = new NodeCache({ stdTTL: 1800 });

app.use(cors());
app.use(express.json());

// Hàm helper để gọi API gốc và xử lý Cache
const fetchFromAPI = async (req, res, endpoint) => {
    // Dùng URL làm key để lưu cache
    const cacheKey = req.originalUrl;
    const cachedData = cache.get(cacheKey);

    if (cachedData) {
        console.log(`[CACHE HIT] Lấy từ cache: ${cacheKey}`);
        return res.json(cachedData);
    }

    try {
        console.log(`[API CALL] Đang gọi: ${API_BASE_URL}${endpoint}`);
        const response = await axios.get(`${API_BASE_URL}${endpoint}`);
        
        // Lưu data vào cache rồi trả về cho client
        cache.set(cacheKey, response.data);
        res.json(response.data);
    } catch (error) {
        console.error(`[ERROR] Lỗi gọi API ${endpoint}:`, error.message);
        res.status(500).json({ status: 'error', message: 'Lỗi server khi lấy dữ liệu truyện' });
    }
};

// --- ĐỊNH NGHĨA CÁC ROUTES ---

// 1. Lấy dữ liệu trang chủ
app.get('/api/home', (req, res) => {
    fetchFromAPI(req, res, '/home');
});

// 2. Lấy danh sách truyện theo loại (truyen-moi, dang-phat-hanh, hoan-thanh, sap-ra-mat)
app.get('/api/danh-sach/:type', (req, res) => {
    const page = req.query.page || 1;
    fetchFromAPI(req, res, `/danh-sach/${req.params.type}?page=${page}`);
});

// 3. Lấy danh sách các thể loại
app.get('/api/the-loai', (req, res) => {
    fetchFromAPI(req, res, '/the-loai');
});

// 4. Lấy chi tiết truyện (gồm cả danh sách chapter)
app.get('/api/truyen-tranh/:slug', (req, res) => {
    fetchFromAPI(req, res, `/truyen-tranh/${req.params.slug}`);
});

// 5. Tìm kiếm truyện (Riêng tìm kiếm thì không nên cache lâu)
app.get('/api/tim-kiem', async (req, res) => {
    const keyword = req.query.keyword || '';
    try {
        const response = await axios.get(`${API_BASE_URL}/tim-kiem?keyword=${encodeURIComponent(keyword)}`);
        res.json(response.data);
    } catch (error) {
        res.status(500).json({ error: 'Lỗi khi tìm kiếm' });
    }
});

// 6. Lấy dữ liệu chi tiết của từng chương (Gọi trực tiếp lên CDN API của nguồn)
app.get('/api/chapter/:id', async (req, res) => {
    const cacheKey = req.originalUrl;
    const cachedData = cache.get(cacheKey);

    // Nếu có cache thì nhả về luôn cho nhanh
    if (cachedData) {
        console.log(`[CACHE HIT] Lấy từ cache: ${cacheKey}`);
        return res.json(cachedData);
    }

    try {
        const chapterId = req.params.id;
        // BẮT BUỘC: Gọi chuẩn sang sv1.otruyencdn.com theo đúng data trả về của API nguồn
        const targetUrl = `https://sv1.otruyencdn.com/v1/api/chapter/${chapterId}`;
        
        console.log(`[API CALL - CHAPTER] Đang gọi trực tiếp CDN: ${targetUrl}`);
        const response = await axios.get(targetUrl);
        
        // Lưu data vào cache và trả về cho Frontend Next.js
        cache.set(cacheKey, response.data);
        res.json(response.data);
    } catch (error) {
        console.error(`[ERROR] Lỗi gọi API chapter ${req.params.id}:`, error.message);
        res.status(500).json({ status: 'error', message: 'Không thể tải nội dung chương này' });
    }
});

// Route test xem server sống không
app.get('/', (req, res) => {
    res.send('DT-MyComic Backend is running!');
});

app.listen(PORT, () => {
    console.log(`🚀 Server đang chạy tại http://localhost:${PORT}`);
});