# 🚀 Production Deployment Guide - REVOXCAFFENIO

## ✅ Pre-Deployment Checklist

### 1. Environment Variables Setup
Before deploying, set up your production environment variables:

**Required:**
- `NEXT_PUBLIC_SUPABASE_URL` - Your production Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` - Your production Supabase anonymous key

**Optional:**
- `NEXT_PUBLIC_DOMAIN` - Your custom domain (e.g., `myrestaurant.com`)
- `NEXT_PUBLIC_GA_ID` - Google Analytics tracking ID

### 2. Supabase Database Setup
Make sure your production Supabase database has:
- ✅ All tables created (orders, menu_items, categories, etc.)
- ✅ RLS policies configured
- ✅ User roles set up
- ✅ Realtime enabled for orders table

### 3. Build Test
Before deploying, test the production build locally:

```bash
cd REVOXCAFFENIO
npm run build
npm run start
```

Visit `http://localhost:3000` and test all features.

---

## 🌐 Deployment Options

### Option 1: Vercel (Recommended - Easiest)

1. **Install Vercel CLI:**
   ```bash
   npm install -g vercel
   ```

2. **Login to Vercel:**
   ```bash
   vercel login
   ```

3. **Deploy:**
   ```bash
   cd REVOXCAFFENIO
   vercel --prod
   ```

4. **Set Environment Variables:**
   - Go to Vercel Dashboard → Your Project → Settings → Environment Variables
   - Add all required variables from `.env.production`

5. **Redeploy** to apply environment variables:
   ```bash
   vercel --prod
   ```

---

### Option 2: Netlify

1. **Install Netlify CLI:**
   ```bash
   npm install -g netlify-cli
   ```

2. **Login to Netlify:**
   ```bash
   netlify login
   ```

3. **Build and Deploy:**
   ```bash
   cd REVOXCAFFENIO
   npm run build
   netlify deploy --prod --dir=.next
   ```

4. **Set Environment Variables:**
   - Go to Netlify Dashboard → Site Settings → Environment Variables
   - Add all required variables

---

### Option 3: Docker (Self-Hosted)

1. **Build Docker Image:**
   ```bash
   cd REVOXCAFFENIO
   docker build -t revoxcaffenio .
   ```

2. **Run Container:**
   ```bash
   docker run -p 3000:3000 \
     -e NEXT_PUBLIC_SUPABASE_URL=your_url \
     -e NEXT_PUBLIC_SUPABASE_ANON_KEY=your_key \
     revoxcaffenio
   ```

---

### Option 4: VPS/Cloud Server (Manual)

1. **SSH into your server**

2. **Install Node.js (v18+):**
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```

3. **Clone/Upload your project**

4. **Install dependencies:**
   ```bash
   cd REVOXCAFFENIO
   npm install
   ```

5. **Set environment variables:**
   ```bash
   nano .env.local
   # Add your production variables
   ```

6. **Build:**
   ```bash
   npm run build
   ```

7. **Run with PM2 (for auto-restart):**
   ```bash
   npm install -g pm2
   pm2 start npm --name "revoxcaffenio" -- start
   pm2 save
   pm2 startup
   ```

---

## 🔒 Security Checklist

Before going live, ensure:

- ✅ All environment variables are set correctly
- ✅ `.env.local` is in `.gitignore` (already done)
- ✅ Supabase RLS policies are enabled
- ✅ HTTPS is enabled (Vercel/Netlify do this automatically)
- ✅ Test all authentication flows
- ✅ Test all user roles (customer, owner, sales)
- ✅ Verify sensitive data is not exposed in console (production build removes logs)

---

## 🧪 Post-Deployment Testing

After deployment, test:

1. **Customer Flow:**
   - Browse menu
   - Add items to cart
   - Place order
   - Download receipt
   - Track order

2. **Dashboard (Owner):**
   - Login with owner account
   - View orders
   - Update order status
   - Manage menu items
   - Manage categories

3. **Sales Page:**
   - Login with sales account
   - View analytics
   - Export reports

4. **Authentication:**
   - Login/Logout
   - Auto-redirect when not authenticated
   - Session persistence

---

## 📊 Monitoring

Consider adding:
- **Error Tracking:** Sentry, LogRocket
- **Analytics:** Google Analytics, Plausible
- **Uptime Monitoring:** UptimeRobot, Pingdom
- **Performance:** Vercel Analytics, Lighthouse CI

---

## 🆘 Troubleshooting

### "Cannot connect to Supabase"
- Check `NEXT_PUBLIC_SUPABASE_URL` is correct
- Verify Supabase project is not paused
- Check network/firewall settings

### "Authentication failed"
- Verify `NEXT_PUBLIC_SUPABASE_ANON_KEY` is correct
- Check user exists in Supabase Auth
- Verify RLS policies allow access

### "Orders not showing"
- Check Supabase Realtime is enabled
- Verify RLS policies on orders table
- Check browser console for errors

---

## 📝 Production Optimizations Applied

✅ **Console logs removed** in production (errors/warnings kept)
✅ **Security headers** configured
✅ **Image optimization** enabled (WebP/AVIF)
✅ **Compression** enabled
✅ **CSS optimization** enabled
✅ **HTTPS redirect** configured (if domain is set)
✅ **X-Powered-By header** disabled

---

## 🎉 You're Ready to Deploy!

Your REVOXCAFFENIO app is production-ready. Choose your deployment method above and follow the steps.

**Good luck with your launch! 🚀**



