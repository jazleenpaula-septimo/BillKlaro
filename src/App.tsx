import { Navigate, Outlet, createHashRouter, RouterProvider } from 'react-router-dom'
import { Shell } from './components/Shell'
import { AppProvider, useApp } from './state/AppState'
import { KlariProvider } from './klari/useKlari'
import { Landing, SignIn, SignUp, SignUpDone } from './pages/Auth'
import Home from './pages/Home'
import { BillPage, ChargePage, UnderstandPage, UploadPage } from './pages/Bill'
import { ComparePage, RateReferencePage, WhatChangedPage } from './pages/Compare'
import { AskPage, FaqPage, GuidePage, SourcesPage, VocabularyPage } from './pages/Learn'
import { PrepareQuestionPage, SavedQuestionsPage } from './pages/Questions'
import { ErrorPage, IntroPage, MorePage, NotFoundPage, OfflinePage } from './pages/More'

function RequireAuth() {
  const { user } = useApp()
  return user ? <Outlet /> : <Navigate to="/welcome" replace />
}

/** Hash routing keeps deep links working on any static host without server rewrites. */
const router = createHashRouter([
  {
    errorElement: <ErrorPage />,
    children: [
      { path: 'welcome', element: <Landing /> },
      { path: 'sign-in', element: <SignIn /> },
      { path: 'sign-up', element: <SignUp /> },
      { path: 'sign-up/done', element: <SignUpDone /> },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <Shell />,
            children: [
              { index: true, element: <Home /> },
              { path: 'bill', element: <BillPage /> },
              { path: 'bill/upload', element: <UploadPage /> },
              { path: 'bill/charge/:id', element: <ChargePage /> },
              { path: 'understand', element: <UnderstandPage /> },
              { path: 'understand/:id', element: <ChargePage /> },
              { path: 'compare', element: <ComparePage /> },
              { path: 'compare/what-changed', element: <WhatChangedPage /> },
              { path: 'compare/rate-reference', element: <RateReferencePage /> },
              { path: 'ask', element: <AskPage /> },
              { path: 'guide', element: <GuidePage /> },
              { path: 'guide/faq', element: <FaqPage /> },
              { path: 'guide/vocabulary', element: <VocabularyPage /> },
              { path: 'guide/sources', element: <SourcesPage /> },
              { path: 'questions', element: <SavedQuestionsPage /> },
              { path: 'questions/new', element: <PrepareQuestionPage /> },
              { path: 'more', element: <MorePage /> },
              { path: 'more/intro', element: <IntroPage /> },
              { path: 'more/offline', element: <OfflinePage /> },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
])

export default function App() {
  return (
    <AppProvider>
      <KlariProvider>
        <RouterProvider router={router} />
      </KlariProvider>
    </AppProvider>
  )
}
