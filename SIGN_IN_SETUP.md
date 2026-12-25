# Sign-in setup: email confirmation and Google (DECISIONS.md #54)

The code is ready; these settings live in Supabase and Google, so a person with access sets them
once. Do them in this order. Never put the passwords or secrets below in the code or in git.

Supabase project: `fdwmnszimvfnzzgpwaba` (dashboard: https://supabase.com/dashboard/project/fdwmnszimvfnzzgpwaba).

## 1. Where Supabase may send people back

Supabase → **Authentication → URL Configuration**:

- **Site URL:** `http://localhost:5174` (change it to the real address once the app is hosted).
- **Redirect URLs:** add `http://localhost:5174/**` (and later the hosted address, e.g. `https://app.example.org/**`).

Without this, the confirmation link and Google send people to the wrong place.

## 2. Gmail as the sender

Supabase's own sender only delivers to people in the Supabase team, a few emails an hour.

1. Pick the Gmail account the emails should come from (a team account is best).
2. In that account, turn on **2-Step Verification**: https://myaccount.google.com/security
3. Create an **app password**: https://myaccount.google.com/apppasswords → name it "Supabase" → copy the 16-letter password (shown once).
4. Supabase → **Authentication → Emails → SMTP Settings** → turn on **Enable custom SMTP**:
   - Sender email: the Gmail address
   - Sender name: `فتبينوا`
   - Host: `smtp.gmail.com`
   - Port: `465`
   - Username: the Gmail address
   - Password: the app password from step 3
5. Save. Gmail allows about 500 emails a day.

## 3. Turn on email confirmation

Supabase → **Authentication → Sign In / Providers → Email** → turn on **Confirm email** → Save.

Accounts that already exist stay confirmed.

## 4. The email's text (optional, recommended)

Supabase → **Authentication → Emails → Templates → Confirm signup**.

Subject: `أكّد بريدك الإلكتروني في فتبينوا`

Body:

```html
<div dir="rtl" style="font-family: Arial, sans-serif; line-height: 1.7">
  <h2>مرحباً بك في فتبينوا</h2>
  <p>اضغط الزر لتأكيد بريدك الإلكتروني وتفعيل حسابك:</p>
  <p><a href="{{ .ConfirmationURL }}" style="background:#b4235a;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">تأكيد البريد الإلكتروني</a></p>
  <p style="color:#666">إن لم تُنشئ حساباً، تجاهل هذه الرسالة.</p>
  <hr>
  <p dir="ltr" style="color:#666">Welcome to Fatabyyano. <a href="{{ .ConfirmationURL }}">Confirm your email</a>. If you didn't create an account, ignore this email.</p>
</div>
```

## 5. Google sign-in

In Google Cloud Console (https://console.cloud.google.com), with a Google account that may create
projects (if your university account is blocked by a policy, use a personal one):

1. Create a project, e.g. "Fatabyyano sign-in".
2. **Google Auth Platform → Branding**: app name `فتبينوا`, a support email → Save.
   **Audience**: External. While it says "Testing", only the test users you list can sign in;
   press **Publish app** to let anyone sign in (no review is needed for name and email only).
3. **Google Auth Platform → Clients → Create client** → **Web application**:
   - Authorized JavaScript origins: `http://localhost:5174`
   - Authorized redirect URIs: `https://fdwmnszimvfnzzgpwaba.supabase.co/auth/v1/callback`
   - Create, then copy the **Client ID** and **Client secret**.
4. Supabase → **Authentication → Sign In / Providers → Google** → turn it on, paste the Client ID
   and Client secret → Save.

**The Google button is hidden for now (DECISIONS.md #55).** On localhost, Google keeps the app in
"Testing" (only listed test users can sign in), because publishing needs a home page and a privacy
policy on a domain you own. After hosting: on Google's **Branding** page add the home page, the
privacy policy link and the domain under **Authorised domains**, press **Publish app** on
**Audience**, add the hosted address to the client's origins, then put `VITE_GOOGLE_SIGN_IN=true`
in the interface's `.env` and restart it.

A person who signs in with Google gets an account like any other (a fact-checker). If they already
have an account with the same address, Supabase joins the two.

## 6. Check it

1. Open http://localhost:5174/auth, choose **إنشاء حساب**, use an address you can read.
2. The page should say **تحقّق من بريدك**; the email arrives from the Gmail address.
3. Click its button: the app opens, signed in, with "تم تأكيد بريدك الإلكتروني".
4. Sign out, press **المتابعة عبر Google**, pick an account: you come back signed in.
