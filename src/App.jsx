import { useEffect, useState } from 'react'
import './App.css'
import Header from './components/layout/Header.jsx'
import Footer from './components/layout/Footer.jsx'
import { ClientRequestsPage, StaffRequestsPage } from './pages/BookingPage.jsx'
import BookingPage from './pages/BookingForm.jsx'
import GalleryPage from './pages/GalleryPage.jsx'
import HomePage from './pages/HomePage.jsx'
import AccessPage from './pages/AccessPage.jsx'
import CatalogAdminPage from './pages/CatalogAdminPage.jsx'

function LensCursor() {
  const [position, setPosition] = useState({ x: -100, y: -100 })

  useEffect(() => {
    const moveLens = (event) => setPosition({ x: event.clientX, y: event.clientY })
    window.addEventListener('pointermove', moveLens, { passive: true })
    return () => window.removeEventListener('pointermove', moveLens)
  }, [])

  return (
    <span className="lens-cursor" style={{ '--lens-x': `${position.x}px`, '--lens-y': `${position.y}px` }} aria-hidden="true">
      <svg viewBox="0 0 48 48" fill="none"><circle cx="21" cy="21" r="13.5"/><circle cx="21" cy="21" r="8"/><path d="m31 31 10 10M21 4v4M4 21h4"/><circle className="lens-cursor__glint" cx="17" cy="17" r="2"/></svg>
    </span>
  )
}

function readRoute() {
  const route = window.location.hash.replace(/^#/, '') || '/'
  return route.startsWith('/') ? route : `/${route}`
}

function readSavedTheme() {
  try {
    return window.localStorage.getItem('lumina-theme') === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export default function App() {
  const [route, setRoute] = useState(readRoute)
  const [theme, setTheme] = useState(readSavedTheme)

  useEffect(() => {
    document.body.dataset.theme = theme
    try {
      window.localStorage.setItem('lumina-theme', theme)
    } catch {
      // The site remains usable when browser storage is disabled.
    }
  }, [theme])

  useEffect(() => {
    const syncRoute = () => {
      setRoute(readRoute())
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    window.addEventListener('hashchange', syncRoute)
    return () => window.removeEventListener('hashchange', syncRoute)
  }, [])

  useEffect(() => {
    if (route === '/paquetes') {
      window.requestAnimationFrame(() => document.getElementById('paquetes')?.scrollIntoView({ behavior: 'smooth' }))
    }
  }, [route])

  const isPackageRoute = route.startsWith('/reservar/')
  const selectedPackage = isPackageRoute
    ? route.slice('/reservar/'.length)
    : null
  let page = <HomePage />

  if (route === '/galeria') {
    page = <GalleryPage />
  } else if (route === '/acceder') {
    page = <AccessPage />
  } else if (route === '/mis-solicitudes') {
    page = <ClientRequestsPage />
  } else if (route === '/agenda') {
    page = <StaffRequestsPage />
  } else if (route === '/admin/paquetes') {
    page = <CatalogAdminPage />
  } else if (isPackageRoute) {
    page = <BookingPage packageSlug={selectedPackage} />
  }

  return (
    <>
      <LensCursor />
      <Header currentRoute={route} theme={theme} onThemeToggle={() => setTheme((current) => current === 'light' ? 'dark' : 'light')} />
      <main id="contenido">{page}</main>
      <Footer />
    </>
  )
}
