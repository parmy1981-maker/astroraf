-- service_role (gebruikt door de checkout-API's: create-payment, webhook,
-- order-status) had nooit GRANTs gekregen op de shop-tabellen -- RLS is
-- hierbij niet het probleem, GRANT is een losse, verplichte laag ervoor.
grant select on public.shop_categories, public.shop_products to service_role;
grant select on public.shop_category_fields, public.shop_product_field_prices to service_role;

grant select, insert, update on public.shop_orders to service_role;
grant select, insert on public.shop_order_items to service_role;
