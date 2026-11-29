import { useNavigate, useRouteError } from 'react-router-dom'
import { AppErrorFallback } from '../components/AppErrorFallback/AppErrorFallback'

export const AppRouteErrorPage = () => {
  const error = useRouteError()
  const navigate = useNavigate()

  return (
    <AppErrorFallback
      error={error}
      onReset={() => {
        void navigate('/')
      }}
    />
  )
}
