
DO $$
DECLARE r uuid; b uuid;
  c_start uuid; c_grill uuid; c_curry uuid; c_rice uuid; c_bread uuid; c_drink uuid; c_dessert uuid;
  i uuid; i_mixgrill uuid; i_butter uuid; i_biryani uuid; i_lassi uuid; i_kunafa uuid; i_tikka uuid;
BEGIN
INSERT INTO public.restaurants (slug, name, description, primary_color, accent_color, plan, max_branches, max_tables, dessert_nudge_threshold)
VALUES ('daily-restaurant','Daily Restaurant','Charcoal grills, slow-cooked curries and fresh breads, served all day in Al Barsha.','#6B1220','#B7862E','free_trial',2,30,120)
RETURNING id INTO r;

INSERT INTO public.branches (restaurant_id, name, address) VALUES (r,'Al Barsha','Al Barsha 1, Dubai, UAE') RETURNING id INTO b;

INSERT INTO public.restaurant_tables (restaurant_id, branch_id, table_number)
SELECT r, b, g::text FROM generate_series(1,12) g;

INSERT INTO public.menu_categories (restaurant_id,name,icon,sort_order) VALUES (r,'Starters','Soup',1) RETURNING id INTO c_start;
INSERT INTO public.menu_categories (restaurant_id,name,icon,sort_order) VALUES (r,'Grills','Flame',2) RETURNING id INTO c_grill;
INSERT INTO public.menu_categories (restaurant_id,name,icon,sort_order) VALUES (r,'Curries','CookingPot',3) RETURNING id INTO c_curry;
INSERT INTO public.menu_categories (restaurant_id,name,icon,sort_order) VALUES (r,'Rice & Biryani','Wheat',4) RETURNING id INTO c_rice;
INSERT INTO public.menu_categories (restaurant_id,name,icon,sort_order) VALUES (r,'Breads','Croissant',5) RETURNING id INTO c_bread;
INSERT INTO public.menu_categories (restaurant_id,name,icon,sort_order) VALUES (r,'Drinks','CupSoda',6) RETURNING id INTO c_drink;
INSERT INTO public.menu_categories (restaurant_id,name,icon,sort_order) VALUES (r,'Desserts','IceCream',7) RETURNING id INTO c_dessert;

-- Starters
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_veg,is_spicy,group_tag,is_popular,sort_order)
VALUES (r,c_start,'Hummus & Pita',22,'Creamy chickpea dip, olive oil, warm pita',true,false,'starter',true,1);
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_veg,is_spicy,group_tag,sort_order)
VALUES (r,c_start,'Chicken Samosa',18,'Four pieces, mint chutney',false,true,'starter',2);
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_veg,is_spicy,group_tag,sort_order)
VALUES (r,c_start,'Fattoush Salad',26,'Crisp greens, sumac, toasted bread',true,false,'starter',3);

-- Grills
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_spicy,group_tag,is_popular,sort_order)
VALUES (r,c_grill,'Mixed Grill Platter',95,'Shish tawook, kofta, lamb chop',false,'bbq',true,1) RETURNING id INTO i_mixgrill;
INSERT INTO public.menu_item_variants (restaurant_id,menu_item_id,variant_name,price,sort_order) VALUES
 (r,i_mixgrill,'Half',95,1),(r,i_mixgrill,'Full',165,2);

INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_spicy,group_tag,is_popular,sort_order)
VALUES (r,c_grill,'Charcoal Chicken Tikka',48,'Yoghurt marinade, chargrilled',true,'bbq',true,2) RETURNING id INTO i_tikka;
INSERT INTO public.menu_item_variants (restaurant_id,menu_item_id,variant_name,price,sort_order) VALUES
 (r,i_tikka,'Boneless',52,1),(r,i_tikka,'On the bone',48,2);

INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,group_tag,sort_order)
VALUES (r,c_grill,'Lamb Kofta Skewers',58,'Two skewers, garlic sauce','bbq',3);

-- Curries
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_spicy,group_tag,is_popular,sort_order)
VALUES (r,c_curry,'Butter Chicken',54,'Slow-simmered tomato and cream',false,'curry',true,1) RETURNING id INTO i_butter;
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_spicy,group_tag,sort_order)
VALUES (r,c_curry,'Lamb Rogan Josh',68,'Kashmiri chillies, slow-cooked lamb',true,'curry',2);
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_veg,group_tag,sort_order)
VALUES (r,c_curry,'Dal Makhani',38,'Black lentils, overnight simmer',true,'curry',3);

-- Rice
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_spicy,group_tag,is_popular,sort_order)
VALUES (r,c_rice,'Chicken Biryani',52,'Sealed dum, served with raita',true,'rice',true,1) RETURNING id INTO i_biryani;
INSERT INTO public.menu_item_variants (restaurant_id,menu_item_id,variant_name,price,sort_order) VALUES
 (r,i_biryani,'Single',52,1),(r,i_biryani,'Sharing',92,2);
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_veg,group_tag,sort_order)
VALUES (r,c_rice,'Saffron Pulao',28,'Basmati, saffron, fried onion',true,'rice',2);
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_veg,group_tag,sort_order)
VALUES (r,c_rice,'Cucumber Raita',12,'Cooling yoghurt side',true,'raita',3);

-- Breads
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_veg,group_tag,sort_order)
VALUES (r,c_bread,'Butter Naan',9,'Tandoor baked',true,'bread',1);
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_veg,group_tag,is_popular,sort_order)
VALUES (r,c_bread,'Garlic Cheese Naan',16,'Stuffed, brushed with garlic butter',true,'bread',true,2);
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_veg,group_tag,sort_order)
VALUES (r,c_bread,'Arabic Bread Basket',14,'Warm pita, za''atar',true,'bread',3);

-- Drinks
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_veg,group_tag,is_popular,sort_order)
VALUES (r,c_drink,'Sweet Lassi',18,'Chilled yoghurt drink',true,'drink',true,1) RETURNING id INTO i_lassi;
INSERT INTO public.menu_item_variants (restaurant_id,menu_item_id,variant_name,price,sort_order) VALUES
 (r,i_lassi,'Sweet',18,1),(r,i_lassi,'Salted',18,2),(r,i_lassi,'Mango',22,3);
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_veg,group_tag,sort_order)
VALUES (r,c_drink,'Fresh Mint Lemonade',20,'Blended with crushed ice',true,'drink',2);
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_veg,group_tag,sort_order)
VALUES (r,c_drink,'Karak Chai',8,'Cardamom, evaporated milk',true,'drink',3);

-- Desserts
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_veg,group_tag,is_popular,sort_order)
VALUES (r,c_dessert,'Kunafa',28,'Warm cheese pastry, sugar syrup',true,'dessert',true,1) RETURNING id INTO i_kunafa;
INSERT INTO public.menu_items (restaurant_id,category_id,name,base_price,notes,is_veg,group_tag,sort_order)
VALUES (r,c_dessert,'Gulab Jamun',18,'Two pieces, rose syrup',true,'dessert',2);

-- Daily specials (0=Sunday)
INSERT INTO public.daily_specials (restaurant_id,day_of_week,menu_item_id) VALUES
 (r,0,i_mixgrill),(r,1,i_butter),(r,2,i_biryani),(r,3,i_tikka),(r,4,i_mixgrill),(r,5,i_biryani),(r,6,i_butter);

-- Pairing rules
INSERT INTO public.pairing_rules (restaurant_id,source_group,target_group,reason) VALUES
 (r,'bbq','bread','pairs with grilled dishes'),
 (r,'bbq','drink','cools down the charcoal heat'),
 (r,'curry','bread','for scooping up the sauce'),
 (r,'curry','rice','usually ordered alongside'),
 (r,'rice','raita','cools down a spicy biryani'),
 (r,'rice','drink','usually ordered alongside'),
 (r,'starter','drink','something to sip while you wait'),
 (r,'dessert','drink','finishes the meal nicely');
END $$;
