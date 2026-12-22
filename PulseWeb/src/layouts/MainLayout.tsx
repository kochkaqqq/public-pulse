import { Toaster } from 'react-hot-toast'
import Sidebar from '../components/Sidebar'
import { TabBar } from '../components/tabs/TabBar'
import { TabKeepAliveContainer } from '../components/tabs/TabKeepAliveContainer'
import './MainLayout.css'

export default function MainLayout() {
  return (
    <div className="layout">
      <Sidebar />
      <div className="main-wrapper">
        <TabBar />
        <main className="main-content">
          <TabKeepAliveContainer />
        </main>
      </div>
      <Toaster position="bottom-right" />
    </div>
  )
}
