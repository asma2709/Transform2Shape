# Supabase Setup Guide for Transform2Shape

## 1. Create a Supabase Project
1. Go to [https://supabase.com](https://supabase.com) and create a new project.
2. Open **SQL Editor** and run the entire [schema.sql](./schema.sql) file.
3. Under **Authentication → URL Configuration**:
   - Set **Site URL** to `http://localhost:5173`.
   - Add `http://localhost:5173/reset-password` to **Redirect URLs**.

## 2. Optional: Supabase Storage Buckets
If you want cloud file persistence instead of local `backend/uploads` and `backend/outputs`:
1. Go to **Storage** and create two private buckets: `uploads` and `models`.
2. Add RLS policies on `storage.objects` restricting `bucket_id in ('uploads', 'models')` to `(storage.foldername(name))[1] = auth.uid()::text`.

## 3. Environment Variables

### Frontend (`d:\Transform2Shape\.env`)
```env
VITE_API_BASE_URL=http://localhost:8000
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

### Backend (`d:\Transform2Shape\backend\.env`)
```env
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
SUPABASE_JWT_SECRET=your_supabase_jwt_secret
```

Never expose `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_JWT_SECRET` in frontend code.
