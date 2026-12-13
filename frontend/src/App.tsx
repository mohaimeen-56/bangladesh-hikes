import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Outlet, ScrollRestoration } from "react-router";

import { Footer } from "./components/Footer";
import { Nav } from "./components/Nav";
import { RequireAuth } from "./components/RequireAuth";
import { Loading } from "./components/ui";
import Home from "./pages/Home";

const Trails = lazy(() => import("./pages/Trails"));
const TrailPage = lazy(() => import("./pages/TrailPage"));
const Departures = lazy(() => import("./pages/Departures"));
const Book = lazy(() => import("./pages/Book"));
const BookingPage = lazy(() => import("./pages/BookingPage"));
const Gallery = lazy(() => import("./pages/Gallery"));
const Stories = lazy(() => import("./pages/Stories"));
const StoryPage = lazy(() => import("./pages/Stories").then((m) => ({ default: m.StoryPage })));
const Reviews = lazy(() => import("./pages/Reviews"));
const Beyond = lazy(() => import("./pages/Beyond"));
const About = lazy(() => import("./pages/About"));
const SignIn = lazy(() => import("./pages/auth/SignIn"));
const SignUp = lazy(() => import("./pages/auth/SignUp"));
const VerifyEmail = lazy(() => import("./pages/auth/EmailFlows").then((m) => ({ default: m.VerifyEmail })));
const ForgotPassword = lazy(() => import("./pages/auth/EmailFlows").then((m) => ({ default: m.ForgotPassword })));
const ResetPassword = lazy(() => import("./pages/auth/EmailFlows").then((m) => ({ default: m.ResetPassword })));
const Account = lazy(() => import("./pages/Account"));
const Admin = lazy(() => import("./pages/Admin"));
const NotFound = lazy(() => import("./pages/NotFound"));

function Layout() {
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Nav />
      <main id="main" tabIndex={-1}>
        <Suspense fallback={<div className="page-pad"><Loading /></div>}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      {/* Every fresh page load shares the key "default"; give each load its own key so it starts at the top. */}
      <ScrollRestoration getKey={(location) => (location.key === "default" ? PAGE_LOAD_KEY : location.key)} />
    </>
  );
}

const PAGE_LOAD_KEY = `load-${Date.now()}`;

const auth = (el: ReactNode, admin = false) => <RequireAuth admin={admin}>{el}</RequireAuth>;

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/trails", element: <Trails /> },
      { path: "/trails/:slug", element: <TrailPage /> },
      { path: "/departures", element: <Departures /> },
      { path: "/book/:departureId", element: auth(<Book />) },
      { path: "/bookings/:ref", element: auth(<BookingPage />) },
      { path: "/gallery", element: <Gallery /> },
      { path: "/stories", element: <Stories /> },
      { path: "/stories/:slug", element: <StoryPage /> },
      { path: "/reviews", element: <Reviews /> },
      { path: "/beyond", element: <Beyond /> },
      { path: "/about", element: <About /> },
      { path: "/signin", element: <SignIn /> },
      { path: "/signup", element: <SignUp /> },
      { path: "/verify-email", element: <VerifyEmail /> },
      { path: "/forgot-password", element: <ForgotPassword /> },
      { path: "/reset-password", element: <ResetPassword /> },
      { path: "/account", element: auth(<Account />) },
      { path: "/admin", element: auth(<Admin />, true) },
      { path: "*", element: <NotFound /> },
    ],
  },
]);
