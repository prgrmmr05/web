-- Jewelry Salon Database Schema
CREATE DATABASE IF NOT EXISTS jewelry_salon CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE jewelry_salon;
SET NAMES utf8mb4;
SET CHARACTER SET utf8mb4;

-- Add is_active column to users table if it doesn't exist
ALTER TABLE users ADD COLUMN is_active BOOLEAN DEFAULT TRUE AFTER role;

-- Users table with roles
CREATE TABLE IF NOT EXISTS users (
    id INT PRIMARY KEY AUTO_INCREMENT,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    phone VARCHAR(20),
    role ENUM('guest', 'client', 'manager', 'admin') DEFAULT 'client',
    is_active BOOLEAN DEFAULT TRUE,
    discount_percent DECIMAL(5,2) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Categories
CREATE TABLE IF NOT EXISTS categories (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    parent_id INT NULL,
    discount_percent DECIMAL(5,2) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL
);

-- Products
CREATE TABLE IF NOT EXISTS products (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    price DECIMAL(10,2) NOT NULL,
    category_id INT NOT NULL,
    image_url VARCHAR(500),
    sku VARCHAR(100) UNIQUE,
    weight DECIMAL(10,3),
    material VARCHAR(100),
    gems TEXT,
    stock INT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES categories(id)
);

-- Product-specific discounts
CREATE TABLE IF NOT EXISTS product_discounts (
    id INT PRIMARY KEY AUTO_INCREMENT,
    product_id INT NOT NULL,
    discount_percent DECIMAL(5,2) NOT NULL,
    start_date DATE,
    end_date DATE,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- Category discounts
CREATE TABLE IF NOT EXISTS category_discounts (
    id INT PRIMARY KEY AUTO_INCREMENT,
    category_id INT NOT NULL,
    discount_percent DECIMAL(5,2) NOT NULL,
    start_date DATE,
    end_date DATE,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
);

-- Promo codes
CREATE TABLE IF NOT EXISTS promo_codes (
    id INT PRIMARY KEY AUTO_INCREMENT,
    code VARCHAR(50) UNIQUE NOT NULL,
    discount_percent DECIMAL(5,2),
    discount_amount DECIMAL(10,2),
    min_order_amount DECIMAL(10,2),
    max_uses INT,
    uses_count INT DEFAULT 0,
    start_date DATE,
    end_date DATE,
    is_active BOOLEAN DEFAULT TRUE,
    max_discount_amount DECIMAL(10,2) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- User-specific discounts
CREATE TABLE IF NOT EXISTS user_discounts (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    discount_percent DECIMAL(5,2) NOT NULL,
    start_date DATE,
    end_date DATE,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Order amount discounts
CREATE TABLE IF NOT EXISTS order_amount_discounts (
    id INT PRIMARY KEY AUTO_INCREMENT,
    min_amount DECIMAL(10,2) NOT NULL,
    discount_percent DECIMAL(5,2) NOT NULL,
    start_date DATE,
    end_date DATE,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Cart
CREATE TABLE IF NOT EXISTS carts (
    id INT PRIMARY KEY AUTO_INCREMENT,
    session_id VARCHAR(255),
    user_id INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- Cart items
CREATE TABLE IF NOT EXISTS cart_items (
    id INT PRIMARY KEY AUTO_INCREMENT,
    cart_id INT NOT NULL,
    product_id INT NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    price_at_add DECIMAL(10,2) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (cart_id) REFERENCES carts(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- Wishlist
CREATE TABLE IF NOT EXISTS wishlists (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    product_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    UNIQUE KEY unique_wishlist (user_id, product_id)
);

-- Pickup points
CREATE TABLE IF NOT EXISTS pickup_points (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(255) NOT NULL,
    address VARCHAR(500) NOT NULL,
    phone VARCHAR(20),
    working_hours VARCHAR(255),
    is_active BOOLEAN DEFAULT TRUE
);

-- Orders
CREATE TABLE IF NOT EXISTS orders (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT,
    status ENUM('pending', 'processing', 'shipped', 'delivered', 'cancelled') DEFAULT 'pending',
    delivery_type ENUM('delivery', 'pickup') NOT NULL,
    delivery_address TEXT,
    pickup_point_id INT,
    delivery_time VARCHAR(100),
    subtotal DECIMAL(10,2) NOT NULL,
    discount_amount DECIMAL(10,2) DEFAULT 0,
    total DECIMAL(10,2) NOT NULL,
    promo_code_id INT,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (promo_code_id) REFERENCES promo_codes(id)
);

-- Order items
CREATE TABLE IF NOT EXISTS order_items (
    id INT PRIMARY KEY AUTO_INCREMENT,
    order_id INT NOT NULL,
    product_id INT NOT NULL,
    product_name VARCHAR(255) NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    quantity INT NOT NULL,
    discount_percent DECIMAL(5,2) DEFAULT 0,
    total DECIMAL(10,2) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id)
);

-- Stock history
CREATE TABLE IF NOT EXISTS stock_history (
    id INT PRIMARY KEY AUTO_INCREMENT,
    product_id INT NOT NULL,
    change_amount INT NOT NULL,
    reason VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- Insert sample data
INSERT INTO categories (name, description) VALUES
('Кольца', 'Обручальные, помолвочные и fashion кольца'),
('Серьги', 'Серьги различных стилей и материалов'),
('Ожерелья', 'Ожерелья, цепочки, кулоны'),
('Браслеты', 'Браслеты и браслеты-цепочки'),
('Подвески', 'Подвески и шармы');

INSERT INTO products (name, description, price, category_id, sku, weight, material, gems, stock) VALUES
('Кольцо "Вечность"', 'Золотое обручальное кольцо с бриллиантами', 45000, 1, 'RING001', 5.2, 'Золото 585', 'Бриллианты', 15),
('Кольцо "Романтика"', 'Серебряное кольцо с розовым кварцем', 8500, 1, 'RING002', 3.1, 'Серебро 925', 'Розовый кварц', 25),
('Серьги "Капли"', 'Золотые серьги-капли с сапфирами', 32000, 2, 'EAR001', 4.5, 'Золото 585', 'Сапфиры', 10),
('Серьги "Классика"', 'Серебряные классические серьги', 3500, 2, 'EAR002', 2.0, 'Серебро 925', 'Без камней', 50),
('Ожерелье "Солнце"', 'Золотое ожерелье с янтарем', 28000, 3, 'NECK001', 8.0, 'Золото 585', 'Янтарь', 8),
('Ожерелье "Луна"', 'Серебряное ожерелье с лунным камнем', 12000, 3, 'NECK002', 6.5, 'Серебро 925', 'Лунный камень', 12),
('Браслет "Элегантность"', 'Золотой браслет с изумрудами', 38000, 4, 'BRAC001', 10.0, 'Золото 585', 'Изумруды', 5),
('Браслет "Деликатность"', 'Серебряный браслет-цепочка', 4500, 4, 'BRAC002', 3.5, 'Серебро 925', 'Без камней', 35),
('Подвеска "Звезда"', 'Золотая подвеска с цирконами', 15000, 5, 'PEND001', 2.8, 'Золото 585', 'Цирконы', 20),
('Подвеска "Сердце"', 'Серебряная подвеска с рубином', 9500, 5, 'PEND002', 2.2, 'Серебро 925', 'Рубин', 18);

INSERT INTO pickup_points (name, address, phone, working_hours) VALUES
('Центральный', 'г. Москва, ул. Тверская, 15', '+7 (495) 123-45-67', 'Пн-Сб: 10:00-20:00, Вс: 11:00-18:00'),
('Северный', 'г. Москва, ул. Ленина, 88', '+7 (495) 987-65-43', 'Пн-Сб: 09:00-21:00'),
('Южный', 'г. Москва, ул. Победы, 12', '+7 (495) 456-78-90', 'Ежедневно: 10:00-22:00');

-- Удаляем старых пользователей и создаём одного админа
DELETE FROM users;

-- Пароль: admin123 (bcrypt хэш)
INSERT INTO users (email, password_hash, first_name, last_name, phone, role, is_active) VALUES
('admin@jewelry.ru', '$2a$10$N9qo8uLOickgx2ZMRZoMye4qDy7iRKKFhp8hN.VnXqDvSZR5V0YW', 'Денис', 'Николаев', '+79000000001', 'admin', TRUE);

INSERT INTO promo_codes (code, discount_percent, min_order_amount, max_uses, end_date) VALUES
('WELCOME10', 10, 10000, 100, '2026-12-31'),
('JEWELRY20', 20, 25000, 50, '2026-06-30');

INSERT INTO order_amount_discounts (min_amount, discount_percent, end_date) VALUES
(50000, 5, '2026-12-31'),
(100000, 10, '2026-12-31');
