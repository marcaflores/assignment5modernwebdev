import { useEffect, useState } from 'react'
import Header from './components/Header'
import SquadPage from './pages/SquadPage'
import ScoutPage from './pages/ScoutPage'
import LoginPage from './pages/LoginPage'
import './App.css'

const PAGES = {
  squad: SquadPage,
  scout: ScoutPage,
  login: LoginPage,
}

// Hash routing (#squad, #scout, #login): works on any static host with no rewrite rules,
// and the back button and shared links work.
function readPage() {
  const page = window.location.hash.replace('#', '')
  return page in PAGES ? page : 'squad'
}

function App() {
  const [page, setPage] = useState(readPage)

  useEffect(() => {
    const onHashChange = () => setPage(readPage())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const Page = PAGES[page]

  return (
    <div className="app">
      <Header page={page} />
      <Page />
    </div>
  )
}

export default App
