function showToast(message, type = 'success') {
    const toast = $('<div class="toast ' + type + '">' + message + '</div>');
    $('.toast-container').append(toast);
    setTimeout(() => toast.fadeOut(300, () => toast.remove()), 3000);
}

$(function() {
    $(document).on('click', '#logoutBtn', function(e) {
        e.preventDefault();
        $.post('/auth/logout', function() { window.location.href = '/'; });
    });

    $(document).on('click', '.add-to-cart', function() {
        const productId = $(this).data('id');
        $.post('/cart/add', { productId, quantity: 1 }, function(res) {
            if (res.success) { $('#cartCount').text(res.cartCount); showToast('Добавлено в корзину!'); }
            else showToast(res.error || 'Ошибка', 'error');
        });
    });

    $(document).on('click', '.add-to-wishlist', function(e) {
        e.preventDefault();
        const productId = $(this).data('id');
        const card = $(this).closest('.product-card');
        $.post('/wishlist/add', { productId }, function(res) {
            if (res.success) { 
                card.find('.add-to-wishlist').hide();
                card.find('.remove-from-wishlist').show();
                showToast('Добавлено в избранное!'); 
            } else { showToast(res.error, 'error'); }
        });
    });

    $(document).on('click', '.remove-from-wishlist', function(e) {
        e.preventDefault();
        const productId = $(this).data('id');
        const card = $(this).closest('.product-card');
        $.post('/wishlist/remove', { productId }, function(res) {
            if (res.success) { 
                card.find('.remove-from-wishlist').hide();
                card.find('.add-to-wishlist').show();
                showToast('Удалено из избранного', 'info'); 
            }
        });
    });

    $(document).on('change', '.cart-quantity', function() {
        const itemId = $(this).data('id');
        const quantity = parseInt($(this).val());
        $.post('/cart/update', { itemId, quantity }, function() { window.location.reload(); });
    });

    $(document).on('click', '.remove-from-cart', function() {
        const itemId = $(this).data('id');
        $.post('/cart/remove', { itemId }, function() { window.location.reload(); });
    });

    $(document).on('submit', '#applyPromoForm', function(e) {
        e.preventDefault();
        $.ajax({ url: '/cart/apply-promo', method: 'POST', data: $(this).serialize(), success: function(res) {
            if (res.success) window.location.reload();
            else alert(res.error);
        }});
    });

    $('#applyFiltersBtn').on('click', function(e) {
        e.preventDefault();
        applyFilters();
    });

    $('#resetFiltersBtn').on('click', function(e) {
        e.preventDefault();
        window.location.href = '/catalog';
    });

    function applyFilters() {
        const params = new URLSearchParams();
        const category = $('#filterCategory').val();
        const minPrice = $('#filterMinPrice').val();
        const maxPrice = $('#filterMaxPrice').val();
        const material = $('#filterMaterial').val();
        const sort = $('#filterSort').val();
        const search = $('#filterSearch').val();
        if (category) params.set('category', category);
        if (minPrice) params.set('minPrice', minPrice);
        if (maxPrice) params.set('maxPrice', maxPrice);
        if (material) params.set('material', material);
        if (sort) params.set('sort', sort);
        if (search) params.set('search', search);
        window.location.href = '/catalog?' + params.toString();
    }

    $(document).on('submit', '#checkoutForm', function(e) {
        e.preventDefault();
        $.ajax({ url: '/order/create', method: 'POST', data: $(this).serialize(), success: function(res) {
            if (res.success) { alert('Заказ #' + res.orderId + ' оформлен!'); window.location.href = '/orders'; }
            else alert(res.error);
        }});
    });

    $(document).on('change', '#deliveryType', function() {
        if ($(this).val() === 'pickup') { $('#deliveryFields').hide(); $('#pickupFields').show(); }
        else { $('#deliveryFields').show(); $('#pickupFields').hide(); }
    });

    $(document).on('submit', '#profileForm', function(e) {
        e.preventDefault();
        $.ajax({ url: '/profile/update', method: 'POST', data: $(this).serialize(), success: function(res) {
            if (res.success) alert('Профиль обновлён!'); else alert(res.error);
        }});
    });

    $(document).on('change', '.order-status', function() {
        const orderId = $(this).data('id');
        const status = $(this).val();
        $.post('/admin/orders/' + orderId + '/status', { status }, function(res) {
            if (res.success) alert('Статус обновлён!'); else alert('Ошибка');
        });
    });
});
