import { HashRouter, Routes, Route } from 'react-router-dom'
import Home from './pages/Home'
import Editor from './pages/Editor'
import Collage from './pages/Collage'
import Account from './pages/Account'
import Camera from './pages/Camera'

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/edit" element={<Editor />} />
        <Route path="/collage" element={<Collage />} />
        <Route path="/camera" element={<Camera />} />
        <Route path="/account" element={<Account />} />
      </Routes>
    </HashRouter>
  )
}
