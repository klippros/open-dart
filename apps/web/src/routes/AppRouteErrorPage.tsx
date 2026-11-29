import { useRouteError } from 'react-router-dom'
import { AppErrorFallback } from '../components/AppErrorFallback/AppErrorFallback'

export const AppRouteErrorPage = () => {
  const error = useRouteError()
  return (
    <AppErrorFallback
      error={error}
      onReset={() => {
        window.location.assign('/')
      }}
    />
  )
}
