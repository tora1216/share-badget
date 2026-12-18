import CalendarPage from './components/CalendarPage'
import { ConfirmProvider } from './components/ConfirmDialog'

export default function Home() {
  return (
    <ConfirmProvider>
      <CalendarPage />
    </ConfirmProvider>
  )
}
