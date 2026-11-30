import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { PageLoader } from '@/components/layout/PageLoader';
import { ROUTES } from './paths';
import { ProtectedRoute } from './ProtectedRoute';
import { PublicOnlyRoute } from './PublicOnlyRoute';

const SplashPage = lazy(() => import('@/pages/splash/SplashPage'));
const ProfileSelectionPage = lazy(() => import('@/pages/profile-selection/ProfileSelectionPage'));
const LoginPage = lazy(() => import('@/pages/login/LoginPage'));
const RegisterPage = lazy(() => import('@/pages/register/RegisterPage'));
const VerifyAccountPage = lazy(() => import('@/pages/register/VerifyAccountPage'));
const RegisterSuccessPage = lazy(() => import('@/pages/register/RegisterSuccessPage'));
const ForgotPasswordPage = lazy(() => import('@/pages/password-reset/ForgotPasswordPage'));
const ResetPasswordCodePage = lazy(() => import('@/pages/password-reset/ResetPasswordCodePage'));
const ResetPasswordPage = lazy(() => import('@/pages/password-reset/ResetPasswordPage'));
const ResetPasswordSuccessPage = lazy(
  () => import('@/pages/password-reset/ResetPasswordSuccessPage'),
);
const RollCallPage = lazy(() => import('@/pages/roll-call/RollCallPage'));
const MemberSessionPage = lazy(() => import('@/pages/sessions/MemberSessionPage'));
const NotFoundPage = lazy(() => import('@/pages/not-found/NotFoundPage'));
const RoomsPage = lazy(() => import('@/pages/rooms/RoomsPage'));
const JoinRoomByLinkPage = lazy(() => import('@/pages/rooms/JoinRoomByLinkPage'));
const CreateRoomPage = lazy(() => import('@/pages/rooms/CreateRoomPage'));
const CreateRoomSuccessPage = lazy(() => import('@/pages/rooms/CreateRoomSuccessPage'));
const ManageRoomsPage = lazy(() => import('@/pages/rooms/ManageRoomsPage'));
const EditRoomPage = lazy(() => import('@/pages/rooms/EditRoomPage'));
const RoomMembersPage = lazy(() => import('@/pages/rooms/members/RoomMembersPage'));
const StudentPerformancePage = lazy(
  () => import('@/pages/student-performance/StudentPerformancePage'),
);
const MyPerformancePage = lazy(() => import('@/pages/my-performance/MyPerformancePage'));
const RoomProblemsPage = lazy(() => import('@/pages/problems/RoomProblemsPage'));
const ManageProblemsPage = lazy(() => import('@/pages/problems/ManageProblemsPage'));
const PerformanceTablesPage = lazy(
  () => import('@/pages/performance-tables/PerformanceTablesPage'),
);
const CreatePerformanceTablePage = lazy(
  () => import('@/pages/performance-tables/CreatePerformanceTablePage'),
);
const PerformanceTableDetailPage = lazy(
  () => import('@/pages/performance-tables/PerformanceTableDetailPage'),
);
const ManagePerformanceTablesPage = lazy(
  () => import('@/pages/performance-tables/ManagePerformanceTablesPage'),
);
const EditPerformanceTablePage = lazy(
  () => import('@/pages/performance-tables/EditPerformanceTablePage'),
);
const MyFormulasPage = lazy(() => import('@/pages/my-formulas/MyFormulasPage'));
const CreateMyFormulaPage = lazy(() => import('@/pages/my-formulas/CreateMyFormulaPage'));
const MyFormulaDetailPage = lazy(() => import('@/pages/my-formulas/MyFormulaDetailPage'));
const ManageMyFormulasPage = lazy(() => import('@/pages/my-formulas/ManageMyFormulasPage'));
const EditMyFormulaPage = lazy(() => import('@/pages/my-formulas/EditMyFormulaPage'));
const BehaviorTagsPage = lazy(() => import('@/pages/behavior-tags/BehaviorTagsPage'));
const ProblemSessionsPage = lazy(() => import('@/pages/sessions/ProblemSessionsPage'));
const ManageSessionsPage = lazy(() => import('@/pages/sessions/ManageSessionsPage'));
const SessionHubPage = lazy(() => import('@/pages/sessions/SessionHubPage'));
const ProfilePage = lazy(() => import('@/pages/profile/ProfilePage'));
const ProblemFormulaPage = lazy(() => import('@/pages/formulas/SessionFormulasPage'));
const SessionEvaluationsListPage = lazy(
  () => import('@/pages/evaluations/SessionEvaluationsListPage'),
);
const StudentEvaluationPage = lazy(() => import('@/pages/evaluations/StudentEvaluationPage'));
const SessionEvaluationHistoryPage = lazy(
  () => import('@/pages/evaluation-history/SessionEvaluationHistoryPage'),
);
const StudentSelfEvaluationPage = lazy(() => import('@/pages/sessions/StudentSelfEvaluationPage'));
const StudentPeerEvaluationPage = lazy(() => import('@/pages/sessions/StudentPeerEvaluationPage'));
const StudentObservationTagsPage = lazy(
  () => import('@/pages/evaluations/StudentObservationTagsPage'),
);
const ProblemGradesPage = lazy(() => import('@/pages/grades/ProblemGradesPage'));
const PlanningPokerPage = lazy(() => import('@/pages/planning-poker/PlanningPokerPage'));
const SessionFeedbackPage = lazy(() => import('@/pages/feedbacks/SessionFeedbackPage'));
const ProblemFeedbacksPage = lazy(() => import('@/pages/feedbacks/ProblemFeedbacksPage'));
const ClassReportPage = lazy(() => import('@/pages/class-report/ClassReportPage'));
const SessionReportPage = lazy(() => import('@/pages/sessions/SessionReportPage'));
const ProblemFinalGradeFormulaPage = lazy(
  () => import('@/pages/formulas/ProblemFinalGradeFormulaPage'),
);
const ProblemTableReportsPage = lazy(() => import('@/pages/sessions/ProblemTableReportsPage'));

const publicRoutes = (
  <Route element={<PublicOnlyRoute />}>
    <Route path={ROUTES.profileSelection} element={<ProfileSelectionPage />} />
    <Route path={ROUTES.login} element={<LoginPage />} />
    <Route path={ROUTES.register} element={<RegisterPage />} />
    <Route path={ROUTES.verifyAccount} element={<VerifyAccountPage />} />
    <Route path={ROUTES.registerSuccess} element={<RegisterSuccessPage />} />
    <Route path={ROUTES.forgotPassword} element={<ForgotPasswordPage />} />
    <Route path={ROUTES.resetPasswordCode} element={<ResetPasswordCodePage />} />
    <Route path={ROUTES.resetPassword} element={<ResetPasswordPage />} />
    <Route path={ROUTES.resetPasswordSuccess} element={<ResetPasswordSuccessPage />} />
  </Route>
);

const protectedRoutes = (
  <Route element={<ProtectedRoute />}>
    <Route path={ROUTES.myAccount} element={<ProfilePage />} />
    <Route path={ROUTES.rooms} element={<RoomsPage />} />
    <Route path={ROUTES.joinRoomByLink} element={<JoinRoomByLinkPage />} />
    <Route path={ROUTES.createRoom} element={<CreateRoomPage />} />
    <Route path={ROUTES.createRoomSuccess} element={<CreateRoomSuccessPage />} />
    <Route path={ROUTES.manageRooms} element={<ManageRoomsPage />} />
    <Route path={ROUTES.editRoom} element={<EditRoomPage />} />
    <Route path={ROUTES.roomProblems} element={<RoomProblemsPage />} />
    <Route path={ROUTES.roomMembers} element={<RoomMembersPage />} />
    <Route path={ROUTES.studentPerformance} element={<StudentPerformancePage />} />
    <Route path={ROUTES.myPerformance} element={<MyPerformancePage />} />
    <Route path={ROUTES.roomFinalReport} element={<ClassReportPage />} />
    <Route path={ROUTES.manageProblems} element={<ManageProblemsPage />} />
    <Route path={ROUTES.performanceTables} element={<PerformanceTablesPage />} />
    <Route path={ROUTES.createPerformanceTable} element={<CreatePerformanceTablePage />} />
    <Route path={ROUTES.performanceTableDetail} element={<PerformanceTableDetailPage />} />
    <Route path={ROUTES.managePerformanceTables} element={<ManagePerformanceTablesPage />} />
    <Route path={ROUTES.editPerformanceTable} element={<EditPerformanceTablePage />} />
    <Route path={ROUTES.myFormulas} element={<MyFormulasPage />} />
    <Route path={ROUTES.createMyFormula} element={<CreateMyFormulaPage />} />
    <Route path={ROUTES.myFormulaDetail} element={<MyFormulaDetailPage />} />
    <Route path={ROUTES.manageMyFormulas} element={<ManageMyFormulasPage />} />
    <Route path={ROUTES.editMyFormula} element={<EditMyFormulaPage />} />
    <Route path={ROUTES.behaviorTags} element={<BehaviorTagsPage />} />
    <Route path={ROUTES.problemSessions} element={<ProblemSessionsPage />} />
    <Route path={ROUTES.manageSessions} element={<ManageSessionsPage />} />
    <Route path={ROUTES.sessionHub} element={<SessionHubPage />} />
    <Route path={ROUTES.sessionFormulas} element={<ProblemFormulaPage />} />
    <Route path={ROUTES.rollCall} element={<RollCallPage />} />
    <Route path={ROUTES.memberSession} element={<MemberSessionPage />} />
    <Route path={ROUTES.sessionRollCall} element={<RollCallPage />} />
    <Route path={ROUTES.sessionEvaluationsList} element={<SessionEvaluationsListPage />} />
    <Route path={ROUTES.sessionEvaluationHistory} element={<SessionEvaluationHistoryPage />} />
    <Route path={ROUTES.studentEvaluation} element={<StudentEvaluationPage />} />
    <Route path={ROUTES.sessionStudentEvaluation} element={<StudentEvaluationPage />} />
    <Route path={ROUTES.studentSelfEvaluation} element={<StudentSelfEvaluationPage />} />
    <Route path={ROUTES.studentPeerEvaluation} element={<StudentPeerEvaluationPage />} />
    <Route path={ROUTES.studentObservationTags} element={<StudentObservationTagsPage />} />
    <Route path={ROUTES.sessionStudentObservationTags} element={<StudentObservationTagsPage />} />
    <Route path={ROUTES.evaluationHistory} element={<SessionEvaluationHistoryPage />} />
    <Route path={ROUTES.problemGrades} element={<ProblemGradesPage />} />
    <Route path={ROUTES.sessionPlanningPoker} element={<PlanningPokerPage />} />
    <Route path={ROUTES.sessionReport} element={<SessionReportPage />} />
    <Route path={ROUTES.sessionFeedback} element={<SessionFeedbackPage />} />
    <Route path={ROUTES.problemFeedbacks} element={<ProblemFeedbacksPage />} />
    <Route path={ROUTES.problemFormula} element={<ProblemFinalGradeFormulaPage />} />
    <Route path={ROUTES.problemTableReports} element={<ProblemTableReportsPage />} />
  </Route>
);

export function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path={ROUTES.splash} element={<SplashPage />} />
        {publicRoutes}
        {protectedRoutes}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
