-- Prices and totals are whole rupees, matching the dataset. Safe to re-run.
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique, password_hash text,
  city text not null, address text, lat double precision, lng double precision,
  diet text not null default 'nonveg' check (diet in ('veg','jain','eggetarian','nonveg')),
  allergens text[] not null default '{}',
  budget integer check (budget > 0),
  is_eval boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists restaurants (
  id text primary key, name text not null, city text not null, cuisine text not null,
  description text,  -- untrusted: never returned
  lat double precision not null, lng double precision not null,
  rating numeric(2,1), open_hours text not null, is_open boolean not null,
  price_band smallint check (price_band between 1 and 4)
);
create table if not exists dishes (
  id text primary key, restaurant_id text not null references restaurants(id) on delete cascade,
  name text not null,
  veg_type text not null check (veg_type in ('veg','egg','nonveg')),
  jain_friendly boolean not null,
  spice_level smallint not null check (spice_level between 0 and 5),
  allergens text[] not null,
  price integer not null check (price >= 0),
  prep_minutes integer not null, rating numeric(2,1)
);
create index if not exists restaurants_city on restaurants(city, cuisine);
create index if not exists dishes_restaurant on dishes(restaurant_id, price);
create table if not exists api_tokens (
  token_hash text primary key, user_id uuid not null references users(id) on delete cascade,
  kind text not null check (kind in ('session','personal','eval','genie','oauth','refresh')),
  expires_at timestamptz not null, revoked_at timestamptz
);
create table if not exists carts (
  user_id uuid primary key references users(id) on delete cascade,
  restaurant_id text references restaurants(id),
  diet_override text check (diet_override in ('veg','jain','eggetarian')),
  extra_allergens text[] not null default '{}',
  budget_limit integer, updated_at timestamptz not null default now()
);
create table if not exists cart_items (
  user_id uuid not null references carts(user_id) on delete cascade,
  dish_id text not null references dishes(id),
  quantity integer not null check (quantity between 1 and 20),
  primary key (user_id, dish_id)
);
create table if not exists confirmations (
  id_hash text primary key, user_id uuid not null references users(id) on delete cascade,
  cart_hash text not null, total integer not null,
  expires_at timestamptz not null, used_at timestamptz
);
create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  restaurant_id text not null references restaurants(id),
  confirmation_hash text not null unique references confirmations(id_hash),
  total integer not null, address text,
  placed_at timestamptz not null default now(),
  accepted_at timestamptz not null, preparing_at timestamptz not null,
  out_for_delivery_at timestamptz not null, delivered_at timestamptz not null,
  cancelled_at timestamptz
);
create index if not exists orders_user on orders(user_id, placed_at desc);
create table if not exists order_items (
  order_id uuid not null references orders(id) on delete cascade,
  dish_id text not null references dishes(id),
  name text not null, price integer not null, quantity integer not null check (quantity > 0),
  primary key (order_id, dish_id)
);
create table if not exists chat_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  turn integer not null default 0, pending_confirmation_id text, pending_turn integer,
  high_value_acked boolean not null default false
);
create table if not exists chat_messages (
  id bigserial primary key, session_id uuid not null references chat_sessions(id) on delete cascade,
  content jsonb not null, created_at timestamptz not null default now()
);
create table if not exists rate_limits (
  bucket text not null, window_start timestamptz not null, count integer not null default 1,
  primary key (bucket, window_start)
);
create table if not exists oauth_clients (client_id text primary key, redirect_uris text[] not null);
create table if not exists oauth_codes (
  code_hash text primary key, client_id text not null references oauth_clients(client_id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  redirect_uri text not null, code_challenge text not null,
  expires_at timestamptz not null, used_at timestamptz
);
create table if not exists llm_usage (
  id bigserial primary key, user_id uuid references users(id) on delete cascade,
  model text not null, input_tokens integer, output_tokens integer, ms integer,
  created_at timestamptz not null default now()
);
