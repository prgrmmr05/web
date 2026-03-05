const express = require('express');
const multer = require('multer');
const { engine } = require('express-handlebars');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');
const path = require('path');

const app = express();
const PORT = 3000;
const JWT_SECRET = 'jewelry-salon-secret-key-2026';

// Multer configuration for file uploads
const storage = multer.diskStorage({
    destination: function(req, file, cb) {
        cb(null, path.join(__dirname, 'public', 'uploads'));
    },
    filename: function(req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

// Ensure uploads directory exists
const fs = require('fs');
const uploadsDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

let pool;

async function initDB() {
    pool = mysql.createPool({
        host: 'localhost',
        user: 'root',
        password: 'root',
        database: 'jewelry_salon',
        waitForConnections: true,
        connectionLimit: 10,
        charset: 'utf8mb4_unicode_ci'
    });
}

// Добавьте это после функции initDB() (примерно после строки 35)
async function calculateProductDiscount(product, userId = null) {
    let totalDiscount = 0;
    const discountsList = [];

    // 1. Скидки на товар
    if (product.product_discounts) {
        for (const d of product.product_discounts) {
            const val = parseFloat(d.discount_percent);
            if (val > 0) {
                totalDiscount += val;
                discountsList.push({ type: 'Скидка на товар', value: val, description: d.description });
            }
        }
    } else {
        // Если скидки не предзагружены, получаем из БД
        const [prodDiscounts] = await pool.query(
            'SELECT * FROM product_discounts WHERE product_id = ? AND is_active = TRUE AND (start_date IS NULL OR start_date <= CURDATE()) AND (end_date IS NULL OR end_date >= CURDATE())',
            [product.id]
        );
        for (const d of prodDiscounts) {
            const val = parseFloat(d.discount_percent);
            if (val > 0) {
                totalDiscount += val;
                discountsList.push({ type: 'Скидка на товар', value: val, description: d.description });
            }
        }
    }

    // 2. Скидка на категорию
    const catDisc = parseFloat(product.cat_discount);
    if (catDisc > 0) {
        totalDiscount += catDisc;
        discountsList.push({ type: 'Скидка категории', value: catDisc, description: 'Скидка на всю категорию' });
    }

    // 3. Скидка пользователя
    if (userId) {
        const [userDiscounts] = await pool.query(
            'SELECT * FROM user_discounts WHERE user_id = ? AND is_active = TRUE AND (start_date IS NULL OR start_date <= CURDATE()) AND (end_date IS NULL OR end_date >= CURDATE())',
            [userId]
        );
        if (userDiscounts[0]) {
            const uVal = parseFloat(userDiscounts[0].discount_percent);
            if (uVal > 0) {
                totalDiscount += uVal;
                discountsList.push({ type: 'Персональная скидка', value: uVal, description: 'Ваша постоянная скидка' });
            }
        }
    }

    // Применяем лимит 40%
    const isMaxLimit = totalDiscount > 40;
    if (totalDiscount > 40) totalDiscount = 40;

    const finalPrice = totalDiscount > 0 ? product.price * (1 - totalDiscount / 100) : product.price;

    return {
        totalDiscount,
        discounts: discountsList,
        finalPrice,
        isMaxLimit,
        originalPrice: product.price
    };
}

app.engine('handlebars', engine({ 
    defaultLayout: 'main', 
    helpers: { 
        eq: (a, b) => a === b, 
        or: (...args) => {
            for (let i = 0; i < args.length - 1; i++) {
                if (args[i]) return true;
            }
            return false;
        },
        isActive: (val) => {
            // Explicit check for active status
            return val === true || val === 1 || val === '1' || val === 'true';
        },
        gt: (a, b) => a > b,
        lt: (a, b) => a < b,
        formatPrice: (p) => p ? p.toLocaleString('ru-RU') + ' ₽' : '0 ₽',
        subtract: (a, b) => a - b,
        add: (a, b) => a + b,
        toString: (n) => String(n),
        json: (obj) => JSON.stringify(obj),
        contains: (arr, val) => arr && arr.includes(val),
        inWishlist: (productId, wishlist) => wishlist && wishlist.some(w => w.product_id === productId),
        range: (start, end) => {
            const arr = [];
            for (let i = start; i <= end; i++) arr.push(i);
            return arr;
        }
    } 
}));

app.set('view engine', 'handlebars');
app.set('views', path.join(__dirname, 'views'));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

app.use((req, res, next) => {
    req.cookies = req.cookies || {};
    next();
});

function authMiddleware(req, res, next) {
    const token = req.cookies.token || req.headers.authorization?.split(' ')[1];
    if (!token) { req.user = null; return next(); }
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded;
    } catch (e) { req.user = null; }
    next();
}

function roleMiddleware(...roles) {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ error: 'Доступ запрещён' });
        next();
    };
}

async function getCartCount(req) {
    if (!pool) return 0;
    try {
        let cartId;
        if (req.user) {
            const [carts] = await pool.query('SELECT id FROM carts WHERE user_id = ?', [req.user.id]);
            cartId = carts[0]?.id;
        } else {
            const sessionId = req.cookies.session_id || (() => { const id = 'sess_' + Date.now(); res.cookie('session_id', id); return id; })();
            const [carts] = await pool.query('SELECT id FROM carts WHERE session_id = ?', [sessionId]);
            cartId = carts[0]?.id;
        }
        if (!cartId) return 0;
        const [items] = await pool.query('SELECT SUM(quantity) as cnt FROM cart_items WHERE cart_id = ?', [cartId]);
        return items[0]?.cnt || 0;
    } catch { return 0; }
}

app.use(authMiddleware);

app.use(async (req, res, next) => {
    res.locals.user = req.user;
    res.locals.cartCount = await getCartCount(req);
    next();
});

app.get('/', async (req, res) => {
    const [products] = await pool.query('SELECT * FROM products WHERE is_active = TRUE ORDER BY created_at DESC LIMIT 8');
    const [categories] = await pool.query('SELECT * FROM categories');
    res.render('home', { products, categories });
});


app.get('/catalog', async (req, res) => {
    const { category, minPrice, maxPrice, material, sort, page = 1, search } = req.query;
    const limit = 9;
    let where = 'WHERE p.is_active = TRUE';
    const params = [];

    if (category) { where += ' AND p.category_id = ?'; params.push(category); }
    if (minPrice) { where += ' AND p.price >= ?'; params.push(minPrice); }
    if (maxPrice) { where += ' AND p.price <= ?'; params.push(maxPrice); }
    if (material) { where += ' AND p.material LIKE ?'; params.push(`%${material}%`); }
    if (search) { where += ' AND (p.name LIKE ? OR p.description LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
    
    const [countRes] = await pool.query(`SELECT COUNT(*) as total FROM products p ${where}`, params);
    const totalPages = Math.ceil(countRes[0].total / limit);
    
    let orderBy = 'ORDER BY p.created_at DESC';
    if (sort === 'price_asc') orderBy = 'ORDER BY p.price ASC';
    if (sort === 'price_desc') orderBy = 'ORDER BY p.price DESC';
    if (sort === 'name') orderBy = 'ORDER BY p.name ASC';
    
    const offset = (page - 1) * limit;
    const [products] = await pool.query(
        `SELECT p.*, c.name as category_name, c.discount_percent as cat_discount 
         FROM products p 
         LEFT JOIN categories c ON p.category_id = c.id 
         ${where} ${orderBy} LIMIT ? OFFSET ?`, 
        [...params, limit, offset]
    );
    
    for (const product of products) {
        // Получаем активные скидки на товар
        const [prodDiscounts] = await pool.query(
            'SELECT * FROM product_discounts WHERE product_id = ? AND is_active = TRUE AND (start_date IS NULL OR start_date <= CURDATE()) AND (end_date IS NULL OR end_date >= CURDATE())',
            [product.id]
        );
        
        // Добавляем скидки к продукту для функции
        product.product_discounts = prodDiscounts;
        
        // Используем нашу функцию для расчета всех скидок
        const discountInfo = await calculateProductDiscount(product, req.user?.id);
        
        // Применяем рассчитанные значения к продукту
        product.discounts = discountInfo.discounts;
        product.maxDiscount = discountInfo.totalDiscount;
        product.finalPrice = discountInfo.finalPrice;
        product.isMaxLimit = discountInfo.isMaxLimit;
    }
    
    const [categories] = await pool.query('SELECT * FROM categories');
    
    res.render('catalog', { 
        products, 
        categories, 
        currentCategory: category, 
        currentMaterial: material, 
        currentSort: sort, 
        currentSearch: search, 
        page, 
        totalPages, 
        filters: { minPrice, maxPrice } 
    });
});

app.get('/about', (req, res) => {
    res.render('about', { title: 'О нас' });
});


app.get('/product/:id', async (req, res) => {
    const [products] = await pool.query(
        'SELECT p.*, c.name as category_name, c.discount_percent as cat_discount FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.id = ?',
        [req.params.id]
    );
    
    if (!products[0]) return res.status(404).render('error', { message: 'Товар не найден' });
    
    const product = products[0];
    
    // Получаем скидки на товар
    const [prodDiscounts] = await pool.query(
        'SELECT * FROM product_discounts WHERE product_id = ? AND is_active = TRUE AND (start_date IS NULL OR start_date <= CURDATE()) AND (end_date IS NULL OR end_date >= CURDATE())',
        [product.id]
    );
    
    // Добавляем скидки к продукту
    product.product_discounts = prodDiscounts;
    
    // Используем нашу функцию
    const discountInfo = await calculateProductDiscount(product, req.user?.id);
    
    const [related] = await pool.query(
        'SELECT * FROM products WHERE category_id = ? AND id != ? AND is_active = TRUE LIMIT 4',
        [product.category_id, product.id]
    );
    
    res.render('product', { 
        product, 
        finalPrice: discountInfo.finalPrice, 
        discount: discountInfo.totalDiscount, 
        isMaxReached: discountInfo.isMaxLimit,
        related, 
        discounts: discountInfo.discounts 
    });
});

app.post('/cart/add', async (req, res) => {
    const { productId, quantity = 1 } = req.body;
    let cartId;
    if (req.user) {
        let [carts] = await pool.query('SELECT id FROM carts WHERE user_id = ?', [req.user.id]);
        if (!carts[0]) { await pool.query('INSERT INTO carts (user_id) VALUES (?)', [req.user.id]); [carts] = await pool.query('SELECT id FROM carts WHERE user_id = ?', [req.user.id]); }
        cartId = carts[0].id;
    } else {
        let sessionId = req.cookies.session_id;
        if (!sessionId) { sessionId = 'sess_' + Date.now(); res.cookie('session_id', sessionId); }
        let [carts] = await pool.query('SELECT id FROM carts WHERE session_id = ?', [sessionId]);
        if (!carts[0]) { await pool.query('INSERT INTO carts (session_id) VALUES (?)', [sessionId]); [carts] = await pool.query('SELECT id FROM carts WHERE session_id = ?', [sessionId]); }
        cartId = carts[0].id;
    }
    const [items] = await pool.query('SELECT * FROM cart_items WHERE cart_id = ? AND product_id = ?', [cartId, productId]);
    if (items[0]) { await pool.query('UPDATE cart_items SET quantity = quantity + ? WHERE id = ?', [quantity, items[0].id]); }
    else {
        const [product] = await pool.query('SELECT price FROM products WHERE id = ?', [productId]);
        if (product[0]) await pool.query('INSERT INTO cart_items (cart_id, product_id, quantity, price_at_add) VALUES (?, ?, ?, ?)', [cartId, productId, quantity, product[0].price]);
    }
    res.json({ success: true, cartCount: await getCartCount(req) });
});

app.get('/cart', async (req, res) => {
    let cartId;
    if (req.user) { 
        const [carts] = await pool.query('SELECT id FROM carts WHERE user_id = ?', [req.user.id]); 
        cartId = carts[0]?.id; 
    } else { 
        const [carts] = await pool.query('SELECT id FROM carts WHERE session_id = ?', [req.cookies?.session_id]); 
        cartId = carts[0]?.id; 
    }
    
    if (!cartId) return res.render('cart', { items: [], subtotal: 0, discount: 0, total: 0 });
    
    const [items] = await pool.query('SELECT ci.*, p.name, p.image_url, p.stock FROM cart_items ci JOIN products p ON ci.product_id = p.id WHERE ci.cart_id = ?', [cartId]);
    
    let subtotal = 0, totalDiscountAmount = 0;
    
    for (const item of items) {
        // Получаем товар со скидкой категории
        const [productData] = await pool.query(
            'SELECT p.*, c.discount_percent as cat_discount FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.id = ?',
            [item.product_id]
        );
        
        if (!productData[0]) continue;
        const prod = productData[0];
        
        // Получаем скидки на товар
        const [prodDiscounts] = await pool.query(
            'SELECT * FROM product_discounts WHERE product_id = ? AND is_active = TRUE AND (start_date IS NULL OR start_date <= CURDATE()) AND (end_date IS NULL OR end_date >= CURDATE())',
            [prod.id]
        );
        
        // Добавляем скидки к продукту для функции calculateProductDiscount
        prod.product_discounts = prodDiscounts;
        
        // Используем нашу функцию для расчета скидок
        const discountInfo = await calculateProductDiscount(prod, req.user?.id);
        
        item.discounts = discountInfo.discounts;
        item.maxDiscount = discountInfo.totalDiscount;
        item.finalPrice = discountInfo.finalPrice;
        item.total = discountInfo.finalPrice * item.quantity;
        item.isMaxLimit = discountInfo.isMaxLimit;
        
        subtotal += item.price_at_add * item.quantity;
        totalDiscountAmount += (item.price_at_add * item.quantity) - item.total;
    }
    
    // Скидка от суммы заказа
    const [amountDiscounts] = await pool.query(
        'SELECT * FROM order_amount_discounts WHERE is_active = TRUE AND (start_date IS NULL OR start_date <= CURDATE()) AND (end_date IS NULL OR end_date >= CURDATE()) AND min_amount <= ? ORDER BY min_amount DESC LIMIT 1',
        [subtotal]
    );
    
    let amountDiscountPercent = 0;
    if (amountDiscounts[0]) amountDiscountPercent = parseFloat(amountDiscounts[0].discount_percent);
    
    const totalDiscountWithAmount = totalDiscountAmount + (subtotal * amountDiscountPercent / 100);
    const total = subtotal - totalDiscountWithAmount;
    
    res.render('cart', { 
        items, 
        subtotal, 
        discount: totalDiscountWithAmount, 
        total, 
        amountDiscount: amountDiscountPercent 
    });
});

app.post('/cart/update', async (req, res) => {
    const { itemId, quantity } = req.body;
    if (quantity <= 0) { await pool.query('DELETE FROM cart_items WHERE id = ?', [itemId]); }
    else { await pool.query('UPDATE cart_items SET quantity = ? WHERE id = ?', [quantity, itemId]); }
    res.json({ success: true });
});

app.post('/cart/remove', async (req, res) => {
    await pool.query('DELETE FROM cart_items WHERE id = ?', [req.body.itemId]);
    res.json({ success: true });
});

app.post('/cart/apply-promo', async (req, res) => {
    const { code } = req.body;
    const [promos] = await pool.query('SELECT * FROM promo_codes WHERE code = ? AND is_active = TRUE AND (start_date IS NULL OR start_date <= CURDATE()) AND (end_date IS NULL OR end_date >= CURDATE())', [code]);
    if (!promos[0]) return res.json({ success: false, error: 'Промокод недействителен' });
    const promo = promos[0];
    if (promo.max_uses && promo.uses_count >= promo.max_uses) return res.json({ success: false, error: 'Промокод исчерпан' });
    res.json({ success: true, promo });
});

app.get('/wishlist', async (req, res) => {
    if (!req.user) return res.redirect('/login');
    const [items] = await pool.query('SELECT w.*, p.name, p.price, p.image_url FROM wishlists w JOIN products p ON w.product_id = p.id WHERE w.user_id = ?', [req.user.id]);
    res.render('wishlist', { items });
});

app.post('/wishlist/add', async (req, res) => {
    if (!req.user) return res.json({ success: false, error: 'Требуется авторизация' });
    try { await pool.query('INSERT INTO wishlists (user_id, product_id) VALUES (?, ?)', [req.user.id, req.body.productId]); }
    catch { return res.json({ success: false, error: 'Уже в избранном' }); }
    res.json({ success: true });
});

app.post('/wishlist/remove', async (req, res) => {
    await pool.query('DELETE FROM wishlists WHERE user_id = ? AND product_id = ?', [req.user.id, req.body.productId]);
    res.json({ success: true });
});

app.get('/checkout', async (req, res) => {
    // Require authentication to checkout
    if (!req.user) return res.redirect('/login?redirect=/checkout');
    let cartId;
    if (req.user) { const [carts] = await pool.query('SELECT id FROM carts WHERE user_id = ?', [req.user.id]); cartId = carts[0]?.id; }
    else { const [carts] = await pool.query('SELECT id FROM carts WHERE session_id = ?', [req.cookies.session_id]); cartId = carts[0]?.id; }
    if (!cartId) return res.redirect('/cart');
    const [items] = await pool.query('SELECT ci.*, p.name, p.price FROM cart_items ci JOIN products p ON ci.product_id = p.id WHERE ci.cart_id = ?', [cartId]);
    if (!items.length) return res.redirect('/cart');
    const [pickupPoints] = await pool.query('SELECT * FROM pickup_points WHERE is_active = TRUE');
    res.render('checkout', { items, pickupPoints, user: req.user });
});

app.post('/order/create', async (req, res) => {
    const { deliveryType, address, pickupPointId, deliveryTime, notes, promoCode } = req.body;
    let cartId;
    
    if (req.user) { 
        const [carts] = await pool.query('SELECT id FROM carts WHERE user_id = ?', [req.user.id]); 
        cartId = carts[0]?.id; 
    } else { 
        const [carts] = await pool.query('SELECT id FROM carts WHERE session_id = ?', [req.cookies.session_id]); 
        cartId = carts[0]?.id; 
    }
    
    if (!cartId) return res.json({ success: false, error: 'Корзина пуста' });
    
    const [items] = await pool.query(
        'SELECT ci.*, p.name, p.price, p.stock, p.category_id FROM cart_items ci JOIN products p ON ci.product_id = p.id WHERE ci.cart_id = ?',
        [cartId]
    );
    
    if (!items.length) return res.json({ success: false, error: 'Корзина пуста' });
    
    let subtotal = 0, totalDiscountAmount = 0;
    const orderItems = [];
    
    for (const item of items) {
        if (item.stock < item.quantity) {
            return res.json({ success: false, error: `Товара "${item.name}" нет в наличии` });
        }
        
        // Получаем товар со скидкой категории
        const [productData] = await pool.query(
            'SELECT p.*, c.discount_percent as cat_discount FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.id = ?',
            [item.product_id]
        );
        
        if (!productData[0]) continue;
        const prod = productData[0];
        
        // Получаем скидки на товар
        const [prodDiscounts] = await pool.query(
            'SELECT * FROM product_discounts WHERE product_id = ? AND is_active = TRUE AND (start_date IS NULL OR start_date <= CURDATE()) AND (end_date IS NULL OR end_date >= CURDATE())',
            [prod.id]
        );
        
        // Добавляем скидки к продукту
        prod.product_discounts = prodDiscounts;
        
        // Используем нашу функцию для расчета скидок
        const discountInfo = await calculateProductDiscount(prod, req.user?.id);
        
        const price = item.price_at_add;
        const finalPrice = discountInfo.finalPrice;
        const itemTotal = finalPrice * item.quantity;
        
        subtotal += price * item.quantity;
        totalDiscountAmount += (price * item.quantity) - itemTotal;
        
        orderItems.push({ 
            productId: item.product_id, 
            name: item.name, 
            price, 
            quantity: item.quantity, 
            discountPercent: discountInfo.totalDiscount, 
            total: itemTotal,
            discounts: discountInfo.discounts,
            isMaxLimit: discountInfo.isMaxLimit
        });
    }
    
    // Дополнительные скидки от суммы заказа
    const [amountDiscounts] = await pool.query(
        'SELECT * FROM order_amount_discounts WHERE is_active = TRUE AND min_amount <= ? ORDER BY min_amount DESC LIMIT 1',
        [subtotal]
    );
    
    if (amountDiscounts[0]) {
        totalDiscountAmount += subtotal * (parseFloat(amountDiscounts[0].discount_percent) / 100);
    }
    
    // Промокоды
    let promoCodeId = null;
    if (promoCode) {
        const [promos] = await pool.query(
            'SELECT * FROM promo_codes WHERE code = ? AND is_active = TRUE AND (start_date IS NULL OR start_date <= CURDATE()) AND (end_date IS NULL OR end_date >= CURDATE())',
            [promoCode]
        );
        
        if (promos[0]) {
            promoCodeId = promos[0].id;
            if (promos[0].discount_percent) {
                totalDiscountAmount += subtotal * (parseFloat(promos[0].discount_percent) / 100);
            } else if (promos[0].discount_amount) {
                totalDiscountAmount += parseFloat(promos[0].discount_amount);
            }
            await pool.query('UPDATE promo_codes SET uses_count = uses_count + 1 WHERE id = ?', [promoCodeId]);
        }
    }
    
    const finalTotal = subtotal - totalDiscountAmount;
    
    const [orderResult] = await pool.query(
        'INSERT INTO orders (user_id, delivery_type, delivery_address, pickup_point_id, delivery_time, subtotal, discount_amount, total, promo_code_id, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', 
        [req.user?.id || null, deliveryType, address, pickupPointId || null, deliveryTime, subtotal, totalDiscountAmount, finalTotal, promoCodeId, notes]
    );
    
    const orderId = orderResult.insertId;
    
    for (const oi of orderItems) {
        await pool.query(
            'INSERT INTO order_items (order_id, product_id, product_name, price, quantity, discount_percent, total) VALUES (?, ?, ?, ?, ?, ?, ?)', 
            [orderId, oi.productId, oi.name, oi.price, oi.quantity, oi.discountPercent, oi.total]
        );
        await pool.query('UPDATE products SET stock = stock - ? WHERE id = ?', [oi.quantity, oi.productId]);
    }
    
    await pool.query('DELETE FROM cart_items WHERE cart_id = ?', [cartId]);
    
    res.json({ success: true, orderId });
});

app.get('/orders', async (req, res) => {
    if (!req.user) return res.redirect('/login');
    const [orders] = await pool.query('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
    res.render('orders', { orders });
});

app.get('/order/:id', async (req, res) => {
    if (!req.user) return res.redirect('/login');
    const [orders] = await pool.query('SELECT * FROM orders WHERE id = ? AND (user_id = ? OR ? IN ("admin", "manager"))', [req.params.id, req.user.id, req.user.role]);
    if (!orders[0]) return res.status(404).render('error', { message: 'Заказ не найден' });
    const [items] = await pool.query('SELECT * FROM order_items WHERE order_id = ?', [req.params.id]);
    res.render('order-detail', { order: orders[0], items });
});

app.get('/login', (req, res) => { 
    if (req.user) return res.redirect('/'); 
    res.render('login', { redirect: req.query.redirect || '' }); 
});
app.get('/register', (req, res) => { if (req.user) return res.redirect('/'); res.render('register', { redirect: req.query.redirect || '' }); });

app.post('/auth/login', async (req, res) => {
    const { email, password, sessionId } = req.body;
    const [users] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    if (!users[0]) return res.json({ success: false, error: 'Пользователь не найден' });
    const valid = await bcrypt.compare(password, users[0].password_hash);
    if (!valid) return res.json({ success: false, error: 'Неверный пароль' });
    
    // Merge guest cart with user cart - use sessionId from form or cookie
    const guestSessionId = sessionId || req.cookies.session_id; console.log('LOGIN - sessionId from form:', sessionId, 'cookie:', req.cookies.session_id, 'guestSessionId:', guestSessionId);
    if (guestSessionId) {
        // Get or create user cart
        let [userCarts] = await pool.query('SELECT id FROM carts WHERE user_id = ?', [users[0].id]);
        let userCartId;
        if (!userCarts[0]) {
            await pool.query('INSERT INTO carts (user_id) VALUES (?)', [users[0].id]);
            [userCarts] = await pool.query('SELECT id FROM carts WHERE user_id = ?', [users[0].id]);
        }
        userCartId = userCarts[0].id;
        
        // Get guest cart
        const [guestCarts] = await pool.query('SELECT id FROM carts WHERE session_id = ?', [guestSessionId]);
        if (guestCarts[0]) {
            const guestCartId = guestCarts[0].id;
            // Get guest cart items
            const [guestItems] = await pool.query('SELECT * FROM cart_items WHERE cart_id = ?', [guestCartId]);
            for (const item of guestItems) {
                // Check if item exists in user cart
                const [existingItems] = await pool.query('SELECT * FROM cart_items WHERE cart_id = ? AND product_id = ?', [userCartId, item.product_id]);
                if (existingItems[0]) {
                    // Update quantity
                    await pool.query('UPDATE cart_items SET quantity = quantity + ? WHERE id = ?', [item.quantity, existingItems[0].id]);
                } else {
                    // Move item to user cart
                    await pool.query('INSERT INTO cart_items (cart_id, product_id, quantity, price_at_add) VALUES (?, ?, ?, ?)', [userCartId, item.product_id, item.quantity, item.price_at_add]);
                }
            }
            // Delete guest cart items
            await pool.query('DELETE FROM cart_items WHERE cart_id = ?', [guestCartId]);
            // Delete guest cart
            await pool.query('DELETE FROM carts WHERE id = ?', [guestCartId]);
        }
    }
    
    const token = jwt.sign({ id: users[0].id, email: users[0].email, role: users[0].role, name: users[0].first_name }, JWT_SECRET, { expiresIn: '7d' });
    res.cookie('token', token, { httpOnly: true, maxAge: 7 * 24 * 60 * 60 * 1000 });
    res.json({ success: true });
});

app.post('/auth/register', async (req, res) => {
    const { email, password, firstName, lastName, phone, sessionId } = req.body;
    try {
        const hash = await bcrypt.hash(password, 10);
        const [result] = await pool.query('INSERT INTO users (email, password_hash, first_name, last_name, phone, role) VALUES (?, ?, ?, ?, ?, "client")', [email, hash, firstName, lastName, phone]);
        
        // Merge guest cart with new user cart
        const guestSessionId = sessionId || req.cookies.session_id;
        if (guestSessionId) {
            const userId = result.insertId;
            // Get or create user cart
            let [userCarts] = await pool.query('SELECT id FROM carts WHERE user_id = ?', [userId]);
            let userCartId;
            if (!userCarts[0]) {
                await pool.query('INSERT INTO carts (user_id) VALUES (?)', [userId]);
                [userCarts] = await pool.query('SELECT id FROM carts WHERE user_id = ?', [userId]);
            }
            userCartId = userCarts[0].id;
            
            // Get guest cart
            const [guestCarts] = await pool.query('SELECT id FROM carts WHERE session_id = ?', [guestSessionId]);
            if (guestCarts[0]) {
                const guestCartId = guestCarts[0].id;
                // Get guest cart items
                const [guestItems] = await pool.query('SELECT * FROM cart_items WHERE cart_id = ?', [guestCartId]);
                for (const item of guestItems) {
                    // Check if item exists in user cart
                    const [existingItems] = await pool.query('SELECT * FROM cart_items WHERE cart_id = ? AND product_id = ?', [userCartId, item.product_id]);
                    if (existingItems[0]) {
                        // Update quantity
                        await pool.query('UPDATE cart_items SET quantity = quantity + ? WHERE id = ?', [item.quantity, existingItems[0].id]);
                    } else {
                        // Move item to user cart
                        await pool.query('INSERT INTO cart_items (cart_id, product_id, quantity, price_at_add) VALUES (?, ?, ?, ?)', [userCartId, item.product_id, item.quantity, item.price_at_add]);
                    }
                }
                // Delete guest cart items
                await pool.query('DELETE FROM cart_items WHERE cart_id = ?', [guestCartId]);
                // Delete guest cart
                await pool.query('DELETE FROM carts WHERE id = ?', [guestCartId]);
            }
        }
        
        const token = jwt.sign({ id: result.insertId, email, role: 'client', name: firstName }, JWT_SECRET, { expiresIn: '7d' });
        res.cookie('token', token, { httpOnly: true, maxAge: 7 * 24 * 60 * 60 * 1000 });
        res.json({ success: true });
    } catch (e) { res.json({ success: false, error: 'Email уже используется' }); }
});

app.post('/auth/logout', (req, res) => { res.clearCookie('token'); res.json({ success: true }); });

app.get('/profile', async (req, res) => {
    if (!req.user) return res.redirect('/login');
    const [users] = await pool.query('SELECT * FROM users WHERE id = ?', [req.user.id]);
    res.render('profile', { user: users[0] });
});

app.post('/profile/update', async (req, res) => {
    if (!req.user) return res.json({ success: false, error: 'Требуется авторизация' });
    const { firstName, lastName, phone } = req.body;
    await pool.query('UPDATE users SET first_name = ?, last_name = ?, phone = ? WHERE id = ?', [firstName, lastName, phone, req.user.id]);
    res.json({ success: true });
});

app.get('/admin', roleMiddleware('admin', 'manager'), async (req, res) => {
    const [orders] = await pool.query('SELECT o.*, u.email, u.first_name FROM orders o LEFT JOIN users u ON o.user_id = u.id ORDER BY o.created_at DESC LIMIT 20');
    const [products] = await pool.query('SELECT * FROM products ORDER BY created_at DESC LIMIT 10');
    const [users] = await pool.query('SELECT * FROM users ORDER BY created_at DESC LIMIT 10');
    res.render('admin/dashboard', { orders, products, users });
});

app.get('/admin/products', roleMiddleware('admin', 'manager'), async (req, res) => {
    const [products] = await pool.query('SELECT p.*, c.name as category_name FROM products p LEFT JOIN categories c ON p.category_id = c.id');
    const [categories] = await pool.query('SELECT * FROM categories');
    res.render('admin/products', { products, categories });
});

app.post('/admin/products', roleMiddleware('admin', 'manager'), async (req, res) => {
    const { name, description, price, categoryId, material, gems, sku, weight, stock, imageUrl } = req.body;
    await pool.query('INSERT INTO products (name, description, price, category_id, material, gems, sku, weight, stock, image_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [name, description, price, categoryId, material, gems, sku, weight, stock, imageUrl || null]);
    res.json({ success: true });
});

app.put('/admin/products/:id', roleMiddleware('admin', 'manager'), async (req, res) => {
    const { name, description, price, categoryId, material, gems, sku, weight, stock, isActive, imageUrl } = req.body;
    await pool.query('UPDATE products SET name = ?, description = ?, price = ?, category_id = ?, material = ?, gems = ?, sku = ?, weight = ?, stock = ?, is_active = ?, image_url = ? WHERE id = ?', [name, description, price, categoryId, material, gems, sku, weight, stock, isActive, imageUrl || null, req.params.id]);
    res.json({ success: true });
});

app.delete('/admin/products/:id', roleMiddleware('admin'), async (req, res) => {
    await pool.query('DELETE FROM products WHERE id = ?', [req.params.id]);
    res.json({ success: true });
});

app.get('/admin/orders', roleMiddleware('admin', 'manager'), async (req, res) => {
    const [orders] = await pool.query('SELECT o.*, u.email, u.first_name, u.last_name FROM orders o LEFT JOIN users u ON o.user_id = u.id ORDER BY o.created_at DESC');
    res.render('admin/orders', { orders });
});

app.post('/admin/orders/:id/status', roleMiddleware('admin', 'manager'), async (req, res) => {
    const { status } = req.body;
    await pool.query('UPDATE orders SET status = ? WHERE id = ?', [status, req.params.id]);
    res.json({ success: true });
});

app.delete('/admin/orders/:id', roleMiddleware('admin', 'manager'), async (req, res) => {
    try {
        // Delete order items first
        await pool.query('DELETE FROM order_items WHERE order_id = ?', [req.params.id]);
        // Delete the order
        await pool.query('DELETE FROM orders WHERE id = ?', [req.params.id]);
        res.json({ success: true });
    } catch (e) {
        console.error(e);
        res.json({ success: false, error: 'Ошибка при удалении: ' + e.message });
    }
});

app.get('/admin/categories', roleMiddleware('admin', 'manager'), async (req, res) => {
    const [categories] = await pool.query('SELECT * FROM categories');
    res.render('admin/categories', { categories });
});

app.post('/admin/categories', roleMiddleware('admin', 'manager'), async (req, res) => {
    const { name, description, discountPercent } = req.body;
    await pool.query('INSERT INTO categories (name, description, discount_percent) VALUES (?, ?, ?)', [name, description, discountPercent || 0]);
    res.json({ success: true });
});

app.put('/admin/categories/:id', roleMiddleware('admin', 'manager'), async (req, res) => {
    const { name, description, discountPercent } = req.body;
    await pool.query('UPDATE categories SET name = ?, description = ?, discount_percent = ? WHERE id = ?', [name, description, discountPercent || 0, req.params.id]);
    res.json({ success: true });
});

app.delete('/admin/categories/:id', roleMiddleware('admin'), async (req, res) => {
    await pool.query('DELETE FROM categories WHERE id = ?', [req.params.id]);
    res.json({ success: true });
});

// User management
app.get('/admin/users', roleMiddleware('admin'), async (req, res) => {
    const [users] = await pool.query('SELECT * FROM users ORDER BY created_at DESC');
    // Convert is_active to proper boolean
    for (const user of users) {
        if (user.is_active !== undefined && user.is_active !== null) {
            user.is_active = (user.is_active === 1 || user.is_active === true || user.is_active === '1' || user.is_active === 'true');
        }
    }
    res.render('admin/users', { users });
});

app.put('/admin/users/:id', roleMiddleware('admin'), async (req, res) => {
    const { firstName, lastName, phone, role, isActive } = req.body;
    // Prevent admin from changing their own role or status
    if (req.params.id == req.user.id) {
        // Can only change name/phone, not role or active status
        await pool.query('UPDATE users SET first_name = ?, last_name = ?, phone = ? WHERE id = ?', [firstName, lastName, phone, req.params.id]);
        return res.json({ success: true });
    }
    await pool.query('UPDATE users SET first_name = ?, last_name = ?, phone = ?, role = ?, is_active = ? WHERE id = ?', [firstName, lastName, phone, role, isActive ? 1 : 0, req.params.id]);
    res.json({ success: true });
});

app.delete('/admin/users/:id', roleMiddleware('admin'), async (req, res) => {
    try {
        if (req.params.id == req.user.id) return res.json({ success: false, error: 'Нельзя удалить самого себя' });
        // First remove user references from orders
        await pool.query('UPDATE orders SET user_id = NULL WHERE user_id = ?', [req.params.id]);
        // Also delete related records
        await pool.query('DELETE FROM carts WHERE user_id = ?', [req.params.id]);
        await pool.query('DELETE FROM wishlists WHERE user_id = ?', [req.params.id]);
        // Now delete the user
        await pool.query('DELETE FROM users WHERE id = ?', [req.params.id]);
        res.json({ success: true });
    } catch (e) {
        console.error(e);
        res.json({ success: false, error: 'Ошибка при удалении: ' + e.message });
    }
});

app.put('/admin/discounts/product/:id', roleMiddleware('admin'), async (req, res) => {
    const { discountPercent, startDate, endDate, isActive } = req.body;
    await pool.query('UPDATE product_discounts SET discount_percent = ?, start_date = ?, end_date = ?, is_active = ? WHERE id = ?', [discountPercent, startDate || null, endDate || null, isActive, req.params.id]);
    res.json({ success: true });
});

app.delete('/admin/discounts/product/:id', roleMiddleware('admin'), async (req, res) => {
    await pool.query('DELETE FROM product_discounts WHERE id = ?', [req.params.id]);
    res.json({ success: true });
});

app.put('/admin/discounts/category/:id', roleMiddleware('admin'), async (req, res) => {
    const { discountPercent, startDate, endDate, isActive } = req.body;
    await pool.query('UPDATE category_discounts SET discount_percent = ?, start_date = ?, end_date = ?, is_active = ? WHERE id = ?', [discountPercent, startDate || null, endDate || null, isActive, req.params.id]);
    res.json({ success: true });
});

app.delete('/admin/discounts/category/:id', roleMiddleware('admin'), async (req, res) => {
    await pool.query('DELETE FROM category_discounts WHERE id = ?', [req.params.id]);
    res.json({ success: true });
});

app.put('/admin/discounts/promo/:id', roleMiddleware('admin'), async (req, res) => {
    const { code, discountPercent, discountAmount, minOrderAmount, maxUses, startDate, endDate, isActive } = req.body;
    await pool.query('UPDATE promo_codes SET code = ?, discount_percent = ?, discount_amount = ?, min_order_amount = ?, max_uses = ?, start_date = ?, end_date = ?, is_active = ? WHERE id = ?', [code, discountPercent || null, discountAmount || null, minOrderAmount || null, maxUses || null, startDate || null, endDate || null, isActive, req.params.id]);
    res.json({ success: true });
});

app.delete('/admin/discounts/promo/:id', roleMiddleware('admin'), async (req, res) => {
    await pool.query('DELETE FROM promo_codes WHERE id = ?', [req.params.id]);
    res.json({ success: true });
});

app.put('/admin/discounts/order-amount/:id', roleMiddleware('admin'), async (req, res) => {
    const { minAmount, discountPercent, startDate, endDate, isActive } = req.body;
    await pool.query('UPDATE order_amount_discounts SET min_amount = ?, discount_percent = ?, start_date = ?, end_date = ?, is_active = ? WHERE id = ?', [minAmount, discountPercent, startDate || null, endDate || null, isActive, req.params.id]);
    res.json({ success: true });
});

app.delete('/admin/discounts/order-amount/:id', roleMiddleware('admin'), async (req, res) => {
    await pool.query('DELETE FROM order_amount_discounts WHERE id = ?', [req.params.id]);
    res.json({ success: true });
});

app.get('/admin/discounts', roleMiddleware('admin'), async (req, res) => {
    const [productDiscounts] = await pool.query('SELECT pd.*, p.name as product_name FROM product_discounts pd JOIN products p ON pd.product_id = p.id');
    const [categoryDiscounts] = await pool.query('SELECT cd.*, c.name as category_name FROM category_discounts cd JOIN categories c ON cd.category_id = c.id');
    const [promoCodes] = await pool.query('SELECT * FROM promo_codes');
    const [orderDiscounts] = await pool.query('SELECT * FROM order_amount_discounts');
    const [products] = await pool.query('SELECT id, name FROM products');
    const [categories] = await pool.query('SELECT id, name FROM categories');
    res.render('admin/discounts', { productDiscounts, categoryDiscounts, promoCodes, orderDiscounts, products, categories });
});

app.post('/admin/discounts/product', roleMiddleware('admin'), async (req, res) => {
    const { productId, discountPercent, startDate, endDate } = req.body;
    if (!productId || !discountPercent) return res.json({ success: false, error: 'Заполните обязательные поля' });
    await pool.query('INSERT INTO product_discounts (product_id, discount_percent, start_date, end_date) VALUES (?, ?, ?, ?)', [productId, discountPercent, startDate || null, endDate || null]);
    res.json({ success: true });
});

app.post('/admin/discounts/category', roleMiddleware('admin'), async (req, res) => {
    const { categoryId, discountPercent, startDate, endDate } = req.body;
    await pool.query('INSERT INTO category_discounts (category_id, discount_percent, start_date, end_date) VALUES (?, ?, ?, ?)', [categoryId, discountPercent, startDate || null, endDate || null]);
    res.json({ success: true });
});

app.post('/admin/discounts/promo', roleMiddleware('admin'), async (req, res) => {
    const { code, discountPercent, discountAmount, minOrderAmount, maxUses, startDate, endDate } = req.body;
    await pool.query('INSERT INTO promo_codes (code, discount_percent, discount_amount, min_order_amount, max_uses, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?, ?)', [code, discountPercent || null, discountAmount || null, minOrderAmount || null, maxUses || null, startDate || null, endDate || null]);
    res.json({ success: true });
});

app.post('/admin/discounts/order-amount', roleMiddleware('admin'), async (req, res) => {
    const { minAmount, discountPercent, startDate, endDate } = req.body;
    await pool.query('INSERT INTO order_amount_discounts (min_amount, discount_percent, start_date, end_date) VALUES (?, ?, ?, ?)', [minAmount, discountPercent, startDate || null, endDate || null]);
    res.json({ success: true });
});

// Product images
app.get('/api/product-images/:productId', async (req, res) => {
    const [images] = await pool.query('SELECT * FROM product_images WHERE product_id = ? ORDER BY sort_order', [req.params.productId]);
    res.json(images);
});

app.post('/api/product-images', roleMiddleware('admin'), async (req, res) => {
    const { productId, imageUrl, isMain } = req.body;
    if (isMain) await pool.query('UPDATE product_images SET is_main = FALSE WHERE product_id = ?', [productId]);
    await pool.query('INSERT INTO product_images (product_id, image_url, is_main) VALUES (?, ?, ?)', [productId, imageUrl, isMain || false]);
    res.json({ success: true });
});

app.delete('/api/product-images/:id', roleMiddleware('admin'), async (req, res) => {
    // Get image URL before deleting to remove file
    const [img] = await pool.query('SELECT image_url FROM product_images WHERE id = ?', [req.params.id]);
    if (img[0] && img[0].image_url.startsWith('/uploads/')) {
        try { fs.unlinkSync(path.join(__dirname, 'public', img[0].image_url)); } catch {}
    }
    await pool.query('DELETE FROM product_images WHERE id = ?', [req.params.id]);
    res.json({ success: true });
});

// File upload endpoint
app.post('/api/upload', roleMiddleware('admin'), upload.single('image'), (req, res) => {
    if (!req.file) return res.json({ success: false, error: 'No file uploaded' });
    res.json({ success: true, url: '/uploads/' + req.file.filename });
});

app.put('/api/product-images/:id', roleMiddleware('admin'), async (req, res) => {
    const { isMain } = req.body;
    if (isMain !== undefined) {
        // Get the product_id first
        const [img] = await pool.query('SELECT product_id FROM product_images WHERE id = ?', [req.params.id]);
        if (img[0] && isMain) {
            await pool.query('UPDATE product_images SET is_main = FALSE WHERE product_id = ?', [img[0].product_id]);
        }
        await pool.query('UPDATE product_images SET is_main = ? WHERE id = ?', [isMain, req.params.id]);
    }
    res.json({ success: true });
});

app.get('/api/products', async (req, res) => {
    const { category, minPrice, maxPrice, material, search, page = 1, limit = 9 } = req.query;
    let where = 'WHERE p.is_active = TRUE';
    const params = [];
    if (category) { where += ' AND p.category_id = ?'; params.push(category); }
    if (minPrice) { where += ' AND p.price >= ?'; params.push(minPrice); }
    if (maxPrice) { where += ' AND p.price <= ?'; params.push(maxPrice); }
    if (material) { where += ' AND p.material LIKE ?'; params.push(`%${material}%`); }
    if (search) { where += ' AND (p.name LIKE ? OR p.description LIKE ? OR p.sku LIKE ?)'; params.push(`%${search}%`, `%${search}%`, `%${search}%`); }
    const offset = (page - 1) * limit;
    const [products] = await pool.query(`SELECT p.*, c.name as category_name FROM products p LEFT JOIN categories c ON p.category_id = c.id ${where} ORDER BY p.created_at DESC LIMIT ? OFFSET ?`, [...params, parseInt(limit), offset]);
    res.json(products);
});

async function start() {
    try { await initDB(); } catch (e) { console.log('DB not connected, run database.sql first'); }
    app.listen(PORT, () => console.log(`Server: http://localhost:${PORT}`));
}
start();
