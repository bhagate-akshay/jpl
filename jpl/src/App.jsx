import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import AdminRoute from './components/AdminRoute'
import AdminDashboard from './pages/admin/AdminDashboard'
import AdminTeamDetails from './pages/admin/AdminTeamDetails'
import AuctionControl from './pages/admin/AuctionControl'
import PlayerForm from './pages/admin/PlayerForm'
import TeamForm from './pages/admin/TeamForm'
import LiveAuction from './pages/auction/LiveAuction'
import LivePlayers from './pages/auction/LivePlayers'
import LiveTeamDetails from './pages/auction/LiveTeamDetails'
import LiveAuctionScreen from './pages/auction/LiveAuctionScreen'
import TeamShowcase from './pages/teams/TeamShowcase'
import Login from './pages/Login'

function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/login" element={<Login />} />
        <Route
          path="/admin/dashboard"
          element={<AdminRoute><AdminDashboard /></AdminRoute>}
        />
        <Route
          path="/admin/players"
          element={<AdminRoute><PlayerForm /></AdminRoute>}
        />
        <Route
          path="/admin/teams"
          element={<AdminRoute><TeamForm /></AdminRoute>}
        />
        <Route
          path="/admin/teams/:teamId"
          element={<AdminRoute><AdminTeamDetails /></AdminRoute>}
        />
        <Route
          path="/admin/auction"
          element={<AdminRoute><AuctionControl /></AdminRoute>}
        />
        <Route path="/auction/live" element={<LiveAuction />} />
        <Route path="/auction/live-screen" element={<LiveAuctionScreen />} />
        <Route path="/teams" element={<TeamShowcase />} />
        <Route path="/auction/live/players" element={<LivePlayers />} />
        <Route path="/auction/live/team/:teamId" element={<LiveTeamDetails />} />
        <Route path="/admin/players/upload" element={<Navigate to="/admin/players" replace />} />
        <Route path="/admin/teams/upload" element={<Navigate to="/admin/teams" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  )
}

export default App
