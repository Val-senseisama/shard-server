export default `#graphql
  scalar JSON

  type Query {
    hello: String
    
    # User queries
   currentUser: UserResponse!
    checkUsername(username: String!): UsernameCheckResponse!
    getSignedUploadUrl: UploadUrlResponse!
    searchUsers(query: String!, type: String): UserSearchResponse!
    
    # Shard queries
    myShards: ShardsResponse!
    getShard(id: ID!): ShardResponse!
    getShardSchedule(shardId: ID!, startDate: String, endDate: String): ScheduleResponse!
    getMySchedule(startDate: String, endDate: String): MyScheduleResponse!
    """Tasks assigned to the caller across every quest they're in. Covers both a
    task assigned individually and every task under a mini-goal assigned as a
    whole. Open quests only; completed tasks excluded unless asked for."""
    getMyAssignedTasks(includeCompleted: Boolean): AssignedTasksResponse!
    getShardAnalytics(shardId: ID!): ShardAnalyticsResponse!
    getAIUsage: AIUsageResponse!
    
    # Friendship queries
    getFriends: FriendsResponse!
    getPendingRequests: PendingRequestsResponse!
    getFriendSuggestions: SuggestionsResponse!
    getFriendshipStatus(friendId: ID!): FriendshipStatusResponse!
    
    # Chat queries
    myChats: ChatsResponse!
    getChatMessages(chatId: ID!, limit: Int, skip: Int, before: ID): ChatMessagesResponse!
    getUnreadCount: UnreadCountResponse!
    getChat(chatId: ID!): GetChatResponse!
    
    # XP & Progression queries
    getXP: XPResponse!
    getStreaks: StreaksResponse!
    getAchievements: AchievementsResponse!
    
    # Challenge queries
    myChallenges: ChallengesResponse!
    getActiveChallengesCount: CountResponse!
    
    # Team queries
    myTeams: TeamsResponse!
    getTeam(teamId: ID!): TeamResponse!

    # Side Quest queries
    mySideQuests: SideQuestsResponse!
    canGenerateSideQuest: GenerateCheckResponse!
    
    # Analytics queries
    getProductivityData: ProductivityResponse!
    getMyStats: StatsResponse!
    
    # Notification queries
    """Fetch a generated share card (completion, milestone) by id."""
    getShareCard(shareId: ID!): ShareCardResponse!
    getNotifications(limit: Int, skip: Int, shardId: ID): NotificationsResponse!
    getUnreadNotificationCount: UnreadNotificationCountResponse!
    getNotificationPreferences: NotificationPreferencesResponse!
    
    # Report queries
    myReports: ReportsResponse!
    getPendingReports: PendingReportsResponse!
    
    # Support queries
    mySupportFlags: SupportFlagsResponse!
    getAllSupportFlags: AllSupportFlagsResponse!

    # Public — Subscription offerings
    listOfferings: [Offering!]!
    mySubscriptionHistory: [SubscriptionHistory!]!
  }

  type Mutation {
    # User mutations
    signup(input: SignupInput!): AuthResponse!
    login(email: String!, password: String!): AuthResponse!
    requestLoginCode(email: String!): MessageResponse!
    verifyLoginCode(email: String!, code: String!): AuthResponse!
    googleSignIn(idToken: String!, referralCode: String, timezone: String): AuthResponse!
    logout: MessageResponse!
    # Called on every app foreground: refreshes presence and keeps the stored
    # IANA timezone in sync with the device, which is what all local-hour
    # scheduling and quiet-hours evaluation depend on.
    syncSession(timezone: String): MessageResponse!
    updateProfile(input: UpdateProfileInput!): ProfileResponse!
    changePassword(currentPassword: String!, newPassword: String!): MessageResponse!
    updateProfilePicture(cloudinaryUrl: String!): ProfilePictureResponse!
    updatePreferences(input: PreferencesInput!): MessageResponse!
    
    # Shard mutations
    """
    Ask which intake questions matter for this goal.

    Stateless and free — it writes nothing and spends no AI credit. The client
    holds the answers and passes them to createShard as a brief, so an abandoned
    interview leaves nothing behind and costs the user nothing.
    """
    startQuestIntake(goal: String!, deadline: String): QuestIntakeResponse!
    """
    Generate a plan into a DRAFT. Writes no quest.

    Spends the AI credit, because the plan is real work — but nothing appears in
    the user's quest list until commitQuestDraft. Abandoning a draft costs a
    credit and nothing else; it does not occupy a free-tier quest slot.
    """
    startQuestDraft(
      goal: String!
      deadline: String
      image: String
      participants: [ParticipantInput!]
      questType: String
      cadence: String
      isPrivate: Boolean
      isAnonymous: Boolean
      brief: QuestBriefInput
    ): QuestDraftResponse!
    """Edit a draft in place. No model call, no credit, no quest written."""
    editQuestDraft(draftId: ID!, edit: DraftEditInput!): QuestDraftResponse!
    """
    Change the plan by describing what's wrong with it.

    Capped per draft and free within the credit already spent on generation —
    charging per refinement would teach people not to ask for the change that
    makes the plan fit.
    """
    refineQuestDraft(draftId: ID!, instruction: String!): QuestDraftRefineResponse!
    """Undo the last refinement. One level deep."""
    undoQuestDraft(draftId: ID!): QuestDraftResponse!
    """
    Correct what you told us about a quest after the fact.

    Never rewrites the plan. An edited brief changes what every later AI touch
    reads — the coach, reflections, weekly tasks, nudge copy — and if the user
    wants the plan itself redone, that is their separate, explicit choice.
    """
    updateShardBrief(shardId: ID!, brief: QuestBriefInput!): ShardResponse!
    """Turn a reviewed draft into a real quest. Idempotent per draft."""
    commitQuestDraft(draftId: ID!): CreateShardResponse!
    createShard(goal: String!, deadline: String, image: String, participants: [ParticipantInput!], isPrivate: Boolean, isAnonymous: Boolean, questType: String, cadence: String, brief: QuestBriefInput): CreateShardResponse!
    createShardManual(input: CreateShardInput!): CreateShardResponse!
    updateShard(id: ID!, input: UpdateShardInput!): ShardResponse!
    deleteShard(id: ID!): MessageResponse!
    addShardParticipant(shardId: ID!, userId: ID!, role: String!): AddParticipantResponse!
    removeShardParticipant(shardId: ID!, userId: ID!): MessageResponse!
    assignMiniGoal(miniGoalId: ID!, userId: ID!, taskIndex: Int): MessageResponse!
    completeMiniGoal(miniGoalId: ID!): CompleteMiniGoalResponse!
    completeHabitCycle(shardId: ID!): CompleteHabitResponse!
    """
    Finish a quest and pay out its rewards (plus an on-time bonus). Idempotent.
    """
    completeShard(shardId: ID!): CompleteShardResponse!
    """Record that the user shared a completion card outward, for the growth loop."""
    recordShare(shareId: ID!, platform: String!): MessageResponse!
    """
    Resolve an overdue task: action is "reschedule" (with newDueDate, defaulting
    to today) or "drop".
    """
    resolveOverdueTask(
      miniGoalId: ID!
      taskIndex: Int!
      action: String!
      newDueDate: String
    ): MessageResponse!
    """
    Spread every late task in the caller's own quests over the days ahead.
    todayStart is the caller's local midnight in epoch millis, weekday their
    local day (0 = Sunday). With dryRun, reports the plan and changes nothing.
    """
    restartFromToday(todayStart: String!, weekday: Int!, dryRun: Boolean): RestartResponse!
    """Restore a streak broken within the repair window."""
    repairStreak: RepairStreakResponse!
    triggerCoachNudge(shardId: ID!): CoachNudgeResult!
    """Move a mini-goal and carry its open tasks with it, preserving the spacing
    between them. newDueDate is epoch millis as a string, and becomes the new due
    date of the LAST open task — which is what a user means by when a mini-goal
    is done. Completed tasks never move; rewriting them would corrupt the record
    of when work actually happened."""
    rescheduleMiniGoal(miniGoalId: ID!, newDueDate: String!): MessageResponse!
    scheduleTasks(shardId: ID!): GenerateTasksResponse!
    generateWeeklyTasks(miniGoalId: ID!, weekNumber: Int, action: String): GenerateTasksResponse!
    deleteTask(miniGoalId: ID!, taskTitle: String!): MessageResponse!
    restoreTask(miniGoalId: ID!, taskTitle: String!): MessageResponse!
    updateMiniGoal(miniGoalId: ID!, input: UpdateMiniGoalInput!): MessageResponse!
    deleteMiniGoal(miniGoalId: ID!): MessageResponse!
    addMiniGoal(shardId: ID!, input: AddMiniGoalInput!): AddMiniGoalResponse!
    addTask(miniGoalId: ID!, title: String!, dueDate: String): MessageResponse!
    updateTask(miniGoalId: ID!, taskIndex: Int!, title: String!, dueDate: String): MessageResponse!
    regenerateShard(shardId: ID!): RegenerateShardResponse!

    # Friendship mutations
    sendFriendRequest(friendId: ID!): MessageResponse!
    acceptFriendRequest(friendId: ID!): MessageResponse!
    rejectFriendRequest(friendId: ID!): MessageResponse!
    cancelFriendRequest(friendId: ID!): MessageResponse!
    unfriend(friendId: ID!): MessageResponse!
    blockUser(userId: ID!): MessageResponse!
    
    # Chat mutations
    createOrGetDirectChat(friendId: ID!): ChatResponse!
    createOrGetShardChat(shardId: ID!): ChatResponse!
    sendMessage(chatId: ID!, content: String!, type: String, replyTo: ID, attachments: [AttachmentInput!]): SendMessageResponse!
    createPoll(chatId: ID!, question: String!, options: [String!]!): SendMessageResponse!
    votePoll(messageId: ID!, optionIndex: Int!): MessageResponse!
    assignTaskFromChat(chatId: ID!, taskId: ID, assigneeId: ID!): SendMessageResponse!
    summonSummary(chatId: ID!): SendMessageResponse!
    markMessagesRead(chatId: ID!, messageIds: [ID!]!): MessageResponse!
    editMessage(messageId: ID!, content: String!): MessageResponse!
    deleteMessage(messageId: ID!): MessageResponse!
    addReaction(messageId: ID!, emoji: String!): MessageResponse!
    removeReaction(messageId: ID!, emoji: String!): MessageResponse!
    
    # XP mutations
    completeTask(shardId: ID!, miniGoalId: ID!, taskIndex: Int!): CompleteTaskResponse!
    uncompleteTask(shardId: ID!, miniGoalId: ID!, taskIndex: Int!): CompleteTaskResponse!
    clearPendingAchievements: MessageResponse!

    # Course import mutations
    """
    Resolve a link, pasted text, or screenshots into a reviewable curriculum.
    Writes a CurriculumDraft (7-day TTL) and returns its id so the client can
    hand it to createShardFromCurriculum. Free — no credit charged here.
    """
    importCurriculum(input: ImportCurriculumInput!): ImportCurriculumResponse!
    """
    Preview dates for a curriculum + rhythm. Pure: no writes, no credit spend.
    Debounce 400ms on the pace step — this is called on every chip tap.
    """
    paceCurriculum(input: PaceCurriculumInput!): PacedPlanPreview!
    """
    Commit a reviewed curriculum as a shard. Charges one credit on success.
    The draft is deleted on success; a failed/declined commit leaves it alive
    so the user can resume from the review screen.
    """
    createShardFromCurriculum(input: CreateFromCurriculumInput!): CreateShardResponse!
    """
    Mark a task and everything before it in curriculum order as complete.
    One XP award, one celebration, one undo toast — not N of each.
    Addressed by (miniGoalId, taskIndex) because tasks have no _id.
    """
    catchUpToTask(shardId: ID!, miniGoalId: ID!, taskIndex: Int!): CatchUpResponse!
    """Reverse a catch-up. Same 5-minute window as uncompleteTask."""
    undoCatchUp(batchId: ID!): CatchUpResponse!
    """
    Re-spread remaining incomplete items over remaining days.
    Always user-initiated. When rhythm is omitted, uses shard.rhythm.
    When supplied, persists it to shard.rhythm for future reflows.
    """
    reflowSchedule(shardId: ID!, rhythm: RhythmInput): CreateShardResponse!
    
    # Team mutations
    createTeam(name: String!, memberIds: [ID!]!): TeamResponse!
    updateTeam(teamId: ID!, name: String, addMemberIds: [ID!], removeMemberIds: [ID!]): TeamResponse!
    deleteTeam(teamId: ID!): MessageResponse!
    leaveTeam(teamId: ID!): MessageResponse!

    # Challenge mutations
    createChallenge(input: CreateChallengeInput!): ChallengeResponse!
    completeChallenge(challengeId: ID!): CompleteChallengeResponse!
    
    # Side Quest mutations
    generateSideQuest(category: String): SideQuestResponse!
    completeSideQuest(sideQuestId: ID!): CompleteSideQuestResponse!
    
    # Analytics are recorded server-side on the completion path in
    # XP.completeTask — there is deliberately no client-facing mutation for it.
    # The old trackActivity mutation was removed: nothing ever called it, so
    # productivityHistory was never written, and a client-reported metric would
    # be both lossy (app killed before the second round trip) and forgeable.

    # Notification mutations
    markNotificationRead(notificationId: ID!): MessageResponse!
    markAllNotificationsRead: MessageResponse!
    updateNotificationPreferences(input: NotificationPreferencesInput!): NotificationPreferencesUpdateResponse!
    deleteNotification(notificationId: ID!): MessageResponse!
    
    # Push Notification mutations
    registerPushToken(token: String!, platform: String!, deviceId: String, buttons: Boolean): MessageResponse!
    unregisterPushToken(token: String!): MessageResponse!
    sendTestNotification: MessageResponse!
    
    # Report mutations
    reportUser(reportedUserId: ID!, reason: String!, details: String, reportedItemId: ID, reportedItemType: String): MessageResponse!
    updateReportStatus(reportId: ID!, status: String!, resolution: String): MessageResponse!
    
    # Support mutations
    createSupportFlag(input: CreateSupportFlagInput!): SupportFlagResponse!
    updateSupportFlag(flagId: ID!, status: String, assignedTo: ID, resolution: String): SupportFlagResponse!

    # Unauthenticated. Backs the public support form on shard.zevbii.com, where the
    # sender has no account (or cannot sign in, which is often why they are
    # writing). Creates a ticket with guestName / guestEmail and no userId.
    createPublicSupportRequest(input: PublicSupportInput!): PublicSupportResponse!
  }

  # Input types
  input SignupInput {
    email: String!
    username: String!
    password: String!
    referralCode: String
    timezone: String
  }

  input UpdateProfileInput {
    username: String
    bio: String
    profilePic: String
    birthdate: String
    timezone: String
  }

  input PreferencesInput {
    workloadLevel: String
    maxTasksPerDay: Int
    workingDays: [Int!]
    preferredTaskDuration: String
  }

  type UserPreferences {
    workloadLevel: String!
    maxTasksPerDay: Int!
    workingDays: [Int!]!
    preferredTaskDuration: String!
  }

  # Response types
  type User {
    id: ID!
    email: String
    username: String
    bio: String
    profilePic: String
    role: String
    emailVerified: Boolean
    xp: Int
    level: Int
    currentStreak: Int
    longestStreak: Int
    lastCompletionDate: String
    streakFreezeTokens: Int
    comebackBonusUntil: String
    achievements: [String]
    strength: Int
    intelligence: Int
    charisma: Int
    endurance: Int
    creativity: Int
    authProvider: String
    isNewUser: Boolean
    preferences: UserPreferences
    subscriptionTier: String
    """When the current paid period ends — the renewal date while active, or the
    cut-off once cancelled. Null for free users. Display only."""
    subscriptionExpiresAt: String
    trialEndsAt: String
    """Whole days of Pro trial left. The trial ends at the first finished quest
    (floored at 7 days, capped at 30), not on a flat countdown."""
    trialDaysRemaining: Int
    """'milestone' if a finished quest is what ends it, 'expiry' if the clock is."""
    trialEndReason: String
    hasCompletedFirstQuest: Boolean
    isInTrial: Boolean
    referralCode: String
    referralCount: Int
    pendingAchievements: [String]
    birthdate: String
    timezone: String
  }

  type UserResponse {
    success: Boolean!
    message: String!
    user: User
  }

  type AuthResponse {
    success: Boolean!
    message: String!
    accessToken: String
    refreshToken: String
    user: User
  }

  type MessageResponse {
    success: Boolean!
    message: String!
  }

  type ProfileResponse {
    success: Boolean!
    message: String!
    user: User
  }

  type UsernameCheckResponse {
    success: Boolean!
    available: Boolean!
  }

  type UploadUrlResponse {
    success: Boolean!
    message: String!
    uploadUrl: String
    params: SignedUploadParams
  }

  type SignedUploadParams {
    apiKey: String!
    timestamp: Int!
    publicId: String!
    signature: String!
    folder: String!
    cloudName: String!
  }

  type ProfilePictureResponse {
    success: Boolean!
    message: String!
    profilePic: String
  }

  type UserSearchResult {
    id: ID!
    username: String!
    profilePic: String
    mutualFriends: Int!
  }

  type UserSearchResponse {
    success: Boolean!
    users: [UserSearchResult!]!
  }

  # Shard types
  type Shard {
    image: String
    id: ID!
    title: String!
    description: String
    status: String!
    progress: ShardProgress!
    timeline: ShardTimeline!
    participants: [Participant!]!
    participantsCount: Int
    rewards: [Reward!]!
    owner: ShardOwner
    minigoals: [MiniGoal!]!
    chatId: ID
    isPrivate: Boolean
    isAnonymous: Boolean
    version: Int
    questType: String
    cadence: String
    habitStreak: Int
    "What the user said at intake. Absent on quests made before the interview."
    brief: QuestBrief
  }

  type QuestBrief {
    done: String
    why: String
    blockers: String
    aids: String
    wantsSuggestions: Boolean
  }

  type ShardProgress {
    completion: Int!
    xpEarned: Int!
    level: Int!
  }

  type ShardTimeline {
    startDate: String!
    endDate: String
  }

  type Participant {
    user: String!
    username: String
    profilePic: String
    role: String!
  }

  type Reward {
    type: String!
    value: JSON!
  }

  type ShardOwner {
    id: ID!
    username: String!
    profilePic: String
  }

  type MiniGoal {
    id: ID!
    shardId: ID!
    title: String!
    description: String
    progress: Int!
    completed: Boolean!
    tasks: [Task!]!
    version: Int
  }

  type Task {
    title: String!
    dueDate: String
    completed: Boolean!
    assignedTo: String
    """What finishing this task is worth. XP is weighted per task now, so the
    client can show the value and size the progress contribution."""
    xpReward: Int
    """Past due and still open. Set by the nightly sweep, which marks lateness
    instead of silently moving the due date. Drives the overdue UI and the
    reschedule-or-drop prompt."""
    overdue: Boolean
    overdueSince: String
  }

  input TaskInput {
    title: String!
  }

  input MiniGoalInput {
    title: String!
    description: String
    tasks: [TaskInput!]
  }

  input UpdateMiniGoalInput {
    title: String
    description: String
    dueDate: String
  }

  input AddMiniGoalInput {
    title: String!
    description: String
    tasks: [TaskInput!]
  }

  type MiniGoalDetail {
    id: ID!
    title: String!
    description: String
    dueDate: String
    tasks: [Task!]!
  }

  type AddMiniGoalResponse {
    success: Boolean!
    message: String!
    miniGoal: MiniGoalDetail
  }

  type RegenerateShardResponse {
    success: Boolean!
    message: String!
    warning: String
    needsUpgrade: Boolean
    miniGoals: [MiniGoalPreview!]
    aiCallsRemaining: Int
  }

  """
  Ids, never indexes: array position is exactly what changes when you reorder,
  so an index-addressed edit racing a reorder edits the wrong thing.
  """
  input DraftEditInput {
    "renameQuest | renamePhase | removePhase | reorderPhase | redatePhase | setDeadline | editTask | addTask | removeTask"
    op: String!
    phaseId: ID
    taskId: ID
    value: String
    toIndex: Int
    "For redatePhase and setDeadline. Epoch millis or ISO."
    dueDate: String
  }

  type QuestDraftResponse {
    success: Boolean!
    message: String
    needsUpgrade: Boolean
    isCrisis: Boolean
    draft: QuestDraft
  }

  type QuestDraft {
    id: ID!
    goal: String!
    deadline: String
    plan: DraftPlan
    "What the user has asked for so far, in order."
    refinements: [String!]!
    refinementsRemaining: Int!
    canUndo: Boolean!
  }

  type QuestDraftRefineResponse {
    success: Boolean!
    message: String
    draft: QuestDraft
    "What actually changed, so the user isn't left diffing it by eye."
    changes: [PlanChange!]!
    refinementsRemaining: Int
  }

  type PlanChange {
    "added | removed | changed | reordered"
    kind: String!
    phaseId: ID!
    title: String!
  }

  type DraftPlan {
    mainQuest: DraftMainQuest!
    miniQuests: [DraftMiniQuest!]!
    "Honest arithmetic, e.g. this lands two weeks past the deadline."
    warning: String
  }

  type DraftMainQuest {
    title: String!
    description: String
    estimatedDuration: String
    xpReward: Int
  }

  type DraftMiniQuest {
    "Stable across edits — array position is not, once you can reorder."
    id: ID!
    title: String!
    description: String
    estimatedDuration: String
    xpReward: Int
    steps: [DraftStep!]!
    "What to search for. Never a URL. Only when the user opted in."
    searchHint: String
    "Set by hand. Overrides the scheduler at commit."
    dueDate: String
  }

  type DraftStep {
    id: ID!
    text: String!
    estimatedDuration: String
    xpReward: Int
  }

  type QuestIntakeResponse {
    success: Boolean!
    message: String
    "Ordered, 2-4 entries. Render in this order; never reorder client-side."
    questions: [IntakeQuestion!]!
  }

  type IntakeQuestion {
    "Stable slot id: done | why | aids | rhythm | blockers. Keys the answer."
    slot: String!
    "Model-authored wording, specific to this goal."
    prompt: String!
    "Which control to render: text | rhythm | resources."
    inputKind: String!
    placeholder: String
    "2-3 tappable answers in the user's voice. Absent for the rhythm slot."
    suggestions: [String!]
  }

  """
  The intake answers, sent back at creation. Every field is optional — each
  question is skippable and the whole interview can be skipped.
  """
  input QuestBriefInput {
    done: String
    why: String
    rhythm: RhythmInput
    blockers: String
    "What they're already following, as free text. A pasted link lands here too."
    aids: String
    "Slots offered and skipped. Drives the skip-rate metric; never re-asked."
    skipped: [String!]
    "Opt in to learning-material suggestions. Off by default; it gates the expensive path."
    wantsSuggestions: Boolean
  }

  input RhythmInput {
    "0-6, Sunday = 0."
    days: [Int!]
    sessionMinutes: Int
    "morning | afternoon | evening"
    timeOfDay: String
    "The user's own words, kept for the prompt when days can't be parsed."
    raw: String
  }

  # ── Course import types ──────────────────────────────────────────────────────

  type CurriculumItem {
    kind: String!
    title: String!
    durationSeconds: Int
    url: String
    externalId: String
    optional: Boolean
    synthesized: Boolean
  }

  type CurriculumSection {
    title: String!
    items: [CurriculumItem!]!
  }

  """
  A normalised course curriculum. Every import source produces this shape;
  everything downstream (enrichment, pacer, shard writer) is identical.
  """
  type Curriculum {
    provider: String!
    fidelity: String!
    title: String!
    author: String
    url: String
    thumbnail: String
    sections: [CurriculumSection!]!
    totalSeconds: Int
    fetchedAt: String!
  }

  input CurriculumItemInput {
    kind: String!
    title: String!
    durationSeconds: Int
    url: String
    externalId: String
    optional: Boolean
    synthesized: Boolean
  }

  input CurriculumSectionInput {
    title: String!
    items: [CurriculumItemInput!]!
  }

  input CurriculumInput {
    provider: String!
    fidelity: String!
    title: String!
    author: String
    url: String
    thumbnail: String
    sections: [CurriculumSectionInput!]!
    totalSeconds: Int
    fetchedAt: String!
  }

  input ImportCurriculumInput {
    "YouTube playlist URL, Udemy link, or any URL to unfurl."
    url: String
    "Raw text pasted from a course page or syllabus."
    pastedText: String
    "Cloudinary URLs for curriculum screenshots (vision adapter, P2)."
    imageUrls: [String!]
    "What the user wants out of the course — drives optional marking in enrichment."
    goal: String
  }

  type ImportCurriculumResponse {
    success: Boolean!
    message: String
    "Opaque id to pass to paceCurriculum and createShardFromCurriculum."
    draftId: ID
    curriculum: Curriculum
    needsUpgrade: Boolean
    "Set when something was lossy — e.g. '3 unavailable videos skipped'."
    notice: String
  }

  input PaceCurriculumInput {
    "The draft returned by importCurriculum."
    draftId: ID!
    rhythm: RhythmInput!
    deadline: String
    maxTasksPerDay: Int
  }

  type PacedMiniGoalPreview {
    title: String!
    dueDate: String!
    taskCount: Int!
    totalSeconds: Int!
  }

  type PacedPlanPreview {
    miniGoals: [PacedMiniGoalPreview!]!
    sessionCount: Int!
    projectedEndDate: String!
    warning: String
  }

  input CreateFromCurriculumInput {
    draftId: ID!
    "The user's edited curriculum (checked-off items, inline title edits)."
    curriculum: CurriculumInput!
    rhythm: RhythmInput!
    """
    Must carry the same deadline and cap the client sent to paceCurriculum.
    The commit re-paces, so anything omitted here produces a quest that differs
    from the plan the user just approved.
    """
    deadline: String
    maxTasksPerDay: Int
    brief: QuestBriefInput
    image: String
    participants: [ParticipantInput!]
    isPrivate: Boolean
    isAnonymous: Boolean
  }

  type CatchUpResponse {
    success: Boolean!
    message: String
    tasksCompleted: Int
    xpAwarded: Int
    batchId: ID
  }

  input CreateShardInput {
    image: String
    title: String!
    description: String
    participants: [ParticipantInput!]
    timeline: TimelineInput!
    rewards: [RewardInput!]
    isPrivate: Boolean
    isAnonymous: Boolean
    questType: String
    cadence: String
    miniGoals: [MiniGoalInput!]
  }

  input ParticipantInput {
    user: ID!
    role: String!
  }

  input TimelineInput {
    startDate: String!
    endDate: String
  }

  input RewardInput {
    type: String!
    value: JSON!
  }

  input UpdateShardInput {
    image: String
    title: String
    description: String
    status: String
    timeline: TimelineInput
    participants: [ParticipantInput!]
    isPrivate: Boolean
    isAnonymous: Boolean
    version: Int
  }

  type CreateShardResponse {
    success: Boolean!
    message: String!
    shard: ShardSummary
    needsUpgrade: Boolean
    aiCallsRemaining: Int
    warning: String
  }

  type MiniGoalPreview {
    id: ID!
    title: String!
    taskCount: Int!
    dueDate: String
  }

  type AIUsageResponse {
    success: Boolean!
    remaining: Int!
    limit: Int!
    canProceed: Boolean!
  }

  type ShardSummary {
    id: ID!
    title: String!
    description: String
    image: String
    status: String!
    progress: ShardProgress!
    aiUsed: Boolean
    aiCallsRemaining: Int
    miniGoals: [MiniGoalPreview!]
    participantsCount: Int
    chatId: ID
  }

  type ShardResponse {
    success: Boolean!
    message: String!
    shard: Shard
  }

  type ShardsResponse {
    success: Boolean!
    shards: [ShardSummary!]!
  }

  type ScheduleResponse {
    success: Boolean!
    message: String
    tasksByDate: JSON
    tasks: [ScheduledTask!]
  }

  type MyScheduleResponse {
    success: Boolean!
    message: String
    tasksByDate: JSON
    tasks: [ScheduledTask!]
    todaysTasks: [ScheduledTask!]
  }

  type ScheduledTask {
    id: ID!
    title: String!
    dueDate: String
    completed: Boolean!
    completedAt: String
    xpReward: Int
    """Past due and still open — drives the overdue styling and the
    reschedule-or-drop prompt. The server marks lateness rather than silently
    moving the due date."""
    overdue: Boolean
    """0-based index within the parent mini-goal; needed by resolveOverdueTask."""
    taskIndex: Int
    miniGoalId: ID
    miniGoalTitle: String
    shardId: ID
    shardTitle: String
  }

  type AssignedTasksResponse {
    success: Boolean!
    message: String
    tasks: [ScheduledTask!]!
  }

  type ShardAnalyticsResponse {
    success: Boolean!
    message: String
    weeklyCompletion: Int!
    dailyProgress: [DailyProgress!]!
    totalTasks: Int!
    completedTasks: Int!
  }

  type DailyProgress {
    date: String!
    tasksCompleted: Int!
    tasksTotal: Int!
  }

  type RestartResponse {
    success: Boolean!
    message: String
    """Late tasks that get a new date."""
    lateMoved: Int!
    """Later tasks pushed back to make room."""
    pushedBack: Int!
    """Last new date, epoch millis."""
    lastDate: String
    """Tasks that end up after their quest's deadline."""
    pastDeadline: Int!
  }

  # Friendship types
  type Friend {
    id: ID!
    username: String!
    profilePic: String
    email: String
    acceptedAt: String
    isOnline: Boolean
    lastActive: String
  }

  type FriendsResponse {
    success: Boolean!
    friends: [Friend!]!
  }

  type PendingRequestsResponse {
    success: Boolean!
    incoming: [Friend!]!
    outgoing: [Friend!]!
  }

  type FriendSuggestion {
    id: ID!
    username: String!
    profilePic: String
  }

  type SuggestionsResponse {
    success: Boolean!
    suggestions: [FriendSuggestion!]!
  }

  type FriendshipStatusResponse {
    success: Boolean!
    status: String!
    requestedBy: String
  }

  # Chat types
  type ChatParticipant {
    id: ID!
    username: String!
    profilePic: String
  }

  type LastMessageData {
    id: ID!
    content: String!
    type: String!
    sender: ChatParticipant!
    createdAt: String!
  }

  type ChatSummary {
    id: ID!
    type: String!
    name: String
    participants: [ChatParticipant!]!
    lastMessage: LastMessageData
    unreadCount: Int!
    createdAt: String!
    updatedAt: String!
  }

  type ChatsResponse {
    success: Boolean!
    chats: [ChatSummary!]!
  }

  type MessageData {
    id: ID!
    content: String!
    type: String!
    mediaUrl: String
    sender: ChatParticipant!
    replyTo: ID
    readBy: [ID!]!
    readAt: [ReadReceipt!]!
    edited: Boolean!
    editedAt: String
    deleted: Boolean!
    attachments: [Attachment!]!
    reactions: [ReactionData!]!
    mentions: [ChatParticipant!]
    poll: PollData
    minitaskRef: MiniTaskRefData
    createdAt: String!
  }

  type PollOptionData {
    text: String!
    votes: [ChatParticipant!]!
  }

  type PollData {
    question: String
    options: [PollOptionData!]!
    multipleAnswers: Boolean!
  }

  type MiniTaskRefData {
    miniGoalId: ID!
    taskId: String!
    miniGoalTitle: String
    taskTitle: String
    assignedTo: ChatParticipant!
  }

  type ReadReceipt {
    userId: ID!
    readAt: String!
  }

  type ChatMessagesResponse {
    success: Boolean!
    message: String
    messages: [MessageData!]!
    nextCursor: ID
    hasMore: Boolean
  }

  type SendMessageResponse {
    success: Boolean!
    message: String!
    messageData: MessageData
    needsUpgrade: Boolean
  }

  type ChatResponse {
    success: Boolean!
    message: String
    chatId: ID
  }

  type GetChatResponse {
    success: Boolean!
    message: String
    chat: ChatDetail
  }

  type ChatDetail {
    id: ID!
    type: String!
    name: String
    participants: [ChatParticipant!]!
    shard: ShardDetail
    createdAt: String!
  }

  type ShardDetail {
    id: ID!
    title: String!
  }

  type UnreadCountResponse {
    success: Boolean!
    count: Int!
  }

  # Participant types
  type AddParticipantResponse {
    success: Boolean!
    message: String!
    addedUser: AddedParticipant
  }

  type AddedParticipant {
    id: ID!
    username: String!
    role: String!
  }

  # XP & Progression types
  type XPResult {
    newXP: Int!
    newLevel: Int!
    leveledUp: Boolean!
    bonusMultiplier: Float
  }

  type XPResponse {
    success: Boolean!
    xp: Int!
    level: Int!
    xpNeeded: Int!
    achievements: [String!]!
    pendingAchievements: [String!]!
  }

  type AchievementDetail {
    id: String!
    name: String!
    description: String!
    icon: String!
    category: String!
    rarity: String!
    earned: Boolean!
    pending: Boolean!
    """
    How far along the unlock condition the user is, and what it takes.
    A padlock with no number is a dead end — this is what makes a locked
    achievement a goal instead of a mystery. Always clamped to the target, and
    reported as full once earned: a current streak can fall back below the
    threshold that unlocked it, and an earned badge must never read 2/7.
    """
    progress: Int!
    target: Int!
  }

  type AchievementsResponse {
    success: Boolean!
    achievements: [AchievementDetail!]!
  }

  type StreakInfo {
    type: String!
    currentStreak: Int!
    longestStreak: Int!
    lastActivityDate: String!
    """
    active | at_risk | frozen | broken | none — drives the streak UI and is what
    the re-engagement campaigns key off.
    """
    state: String
    freezesAvailable: Int
    """True when today's streak isn't secured yet."""
    atRiskToday: Boolean
  }

  type StreaksResponse {
    success: Boolean!
    streaks: [StreakInfo!]!
  }

  type CompleteShardResponse {
    success: Boolean!
    message: String!
    xpEarned: Int
    xpResult: XPResult
    completion: Int
    onTime: Boolean
    """Id of the generated completion card, for sharing."""
    shareId: ID
    """The user's first-ever quest completion — ends the Pro trial and is the
    moment the upsell is shown."""
    isFirstCompletion: Boolean
    alreadyComplete: Boolean
  }

  """A shareable artifact generated when something worth showing off happens."""
  type ShareCard {
    id: ID!
    type: String!
    headline: String!
    subline: String
    questTitle: String
    completion: Int
    xpEarned: Int
    daysTaken: Int
    onTime: Boolean
    """Ready-made text for the OS share sheet."""
    shareText: String!
    createdAt: String!
  }

  type ShareCardResponse {
    success: Boolean!
    message: String
    card: ShareCard
  }

  type RepairStreakResponse {
    success: Boolean!
    message: String!
    """The streak length restored, when the repair succeeded."""
    restored: Int
    """
    Never set: repair is free for everyone. Kept because released app builds
    still select it.
    """
    needsUpgrade: Boolean
  }

  type CompleteTaskResponse {
    success: Boolean!
    message: String!
    xpEarned: Int!
    xpResult: XPResult
    achievements: [String!]!
  }

  # Challenge types
  input CreateChallengeInput {
    type: String!
    title: String!
    description: String
    targetDate: String!
    shardId: ID
    xpReward: Int
  }
  type ChallengeSummary {
    id: ID!
    type: String!
    title: String!
    description: String
    targetDate: String!
    xpReward: Int!
  }

  type ChallengesResponse {
    success: Boolean!
    challenges: [ChallengeSummary!]!
  }

  type ChallengeResponse {
    success: Boolean!
    message: String!
    challenge: ChallengeSummary
  }

  type CompleteChallengeResponse {
    success: Boolean!
    message: String!
    xpEarned: Int!
    xpResult: XPResult
  }

  type CountResponse {
    success: Boolean!
    count: Int!
  }

  # Side Quest types
  type SideQuestSummary {
    id: ID!
    title: String!
    description: String!
    difficulty: String!
    xpReward: Int!
    category: String!
    createdAt: String!
  }

  type SideQuestsResponse {
    success: Boolean!
    sideQuests: [SideQuestSummary!]!
  }

  # ─── Teams ────────────────────────────────────────────────────────────────────

  type TeamMember {
    id: ID!
    username: String!
    profilePic: String
  }

  type Team {
    id: ID!
    name: String!
    owner: TeamMember!
    members: [TeamMember!]!
    memberCount: Int!
    chatId: ID
    createdAt: String!
  }

  type TeamResponse {
    success: Boolean!
    message: String
    team: Team
  }

  type TeamsResponse {
    success: Boolean!
    teams: [Team!]!
  }

  type SideQuestResponse {
    success: Boolean!
    message: String!
    sideQuest: SideQuestSummary
    needsToComplete: Boolean
    activeShardsCount: Int
    existingSideQuest: ExistingSideQuest
    needsUpgrade: Boolean
  }

  type ExistingSideQuest {
    id: ID!
    title: String!
  }

  type CompleteSideQuestResponse {
    success: Boolean!
    message: String!
    xpEarned: Int!
    xpResult: XPResult
  }

  type GenerateCheckResponse {
    success: Boolean!
    canGenerate: Boolean!
    reasons: GenerateReasons!
  }

  type GenerateReasons {
    tooManyShards: Boolean!
    hasRecentSideQuest: Boolean!
    activeShardsCount: Int!
  }

  type CompleteMiniGoalResponse {
    success: Boolean!
    message: String!
    xpEarned: Int!
    xpResult: XPResult
    shardProgress: Int!
  }

  type CompleteHabitResponse {
    success: Boolean!
    message: String!
    xpEarned: Int
    newStreak: Int
  }

  type CoachNudgeResult {
    success: Boolean!
    message: String!
    nudge: String
  }

  type GenerateTasksResponse {
    success: Boolean!
    message: String!
    tasks: [Task!]
    aiCallsRemaining: Int
    needsUpgrade: Boolean
  }

  # Analytics types
  type DailyData {
    date: String!
    tasksCompleted: Int!
    xpEarned: Int!
    shardsActive: Int!
  }

  type ProductivityResponse {
    success: Boolean!
    message: String
    weeklyData: [DailyData!]!
    monthlyData: [DailyData!]!
    insights: [String!]!
    struggleAreas: [String!]!
    averageCompletionRate: Float!
    needsUpgrade: Boolean
  }

  type StatsData {
    activeShards: Int!
    completedShards: Int!
    activeMinigoals: Int!
    completedMinigoals: Int!
    completionRate: Int!
  }

  type StatsResponse {
    success: Boolean!
    stats: StatsData!
  }

  # Notification types
  type NotificationData {
    id: ID!
    message: String!
    """Persisted notification type, e.g. quest_deadline."""
    type: String
    """Finer-grained bus kind, e.g. streak_at_risk."""
    kind: String
    """quests | social | rewards | system — what the filter tabs use."""
    category: String
    """Deep-link target for tapping the row, when there is one."""
    screen: String
    shardId: ID
    miniGoalId: ID
    read: Boolean!
    triggerAt: String!
    createdAt: String!
  }

  type NotificationsResponse {
    success: Boolean!
    notifications: [NotificationData!]!
  }

  type UnreadNotificationCountResponse {
    success: Boolean!
    count: Int!
  }

  input NotificationPreferencesInput {
    friendRequests: Boolean
    messages: Boolean
    shardInvites: Boolean
    shardUpdates: Boolean
    questDeadlines: Boolean
    achievements: Boolean
    quietHoursEnabled: Boolean
    quietHoursStart: String
    quietHoursEnd: String
    pushEnabled: Boolean
    emailEnabled: Boolean
    reminderHour: Int
  }

  type NotificationPreferenceData {
    friendRequests: Boolean!
    messages: Boolean!
    shardInvites: Boolean!
    shardUpdates: Boolean!
    questDeadlines: Boolean!
    achievements: Boolean!
    quietHoursEnabled: Boolean!
    quietHoursStart: String!
    quietHoursEnd: String!
    pushEnabled: Boolean!
    emailEnabled: Boolean!
    reminderHour: Int
  }

  type NotificationPreferencesResponse {
    success: Boolean!
    preferences: NotificationPreferenceData!
  }

  type NotificationPreferencesUpdateResponse {
    success: Boolean!
    message: String!
    preferences: NotificationPreferenceData!
  }

  # Report types
  type ReportData {
    id: ID!
    reason: String!
    status: String!
    reviewedAt: String
    resolution: String
    createdAt: String!
  }

  type ReportsResponse {
    success: Boolean!
    reports: [ReportData!]!
  }

  type UserInfo {
    id: ID!
    username: String!
  }

  type PendingReportData {
    id: ID!
    reporter: UserInfo!
    reportedUser: UserInfo!
    reason: String!
    details: String
    status: String!
    createdAt: String!
  }

  type PendingReportsResponse {
    success: Boolean!
    reports: [PendingReportData!]!
  }

  # Support types
  input PublicSupportInput {
    name: String!
    email: String!
    issueType: String!
    title: String!
    description: String!
    priority: String
  }

  # Deliberately returns no ticket data. An unauthenticated caller must not be
  # able to read back ids or confirm which addresses exist in the system.
  type PublicSupportResponse {
    success: Boolean!
    message: String!
  }

  input CreateSupportFlagInput {
    issueType: String!
    title: String!
    description: String!
    priority: String
    attachments: [String!]
  }

  type SupportFlagData {
    id: ID!
    title: String!
    issueType: String!
    priority: String!
    status: String!
    resolution: String
    updatedAt: String!
    createdAt: String!
  }

  type SupportFlagsResponse {
    success: Boolean!
    flags: [SupportFlagData!]!
  }

  type SupportFlagWithUser {
    id: ID!
    # Nullable: guest tickets from the public form on shard.zevbii.com have no account
    # behind them. Was UserInfo! — a single guest ticket made the whole list
    # error out under the non-null rule.
    user: UserInfo
    guestName: String
    guestEmail: String
    title: String!
    issueType: String!
    priority: String!
    status: String!
    updatedAt: String!
    createdAt: String!
  }

  type AllSupportFlagsResponse {
    success: Boolean!
    flags: [SupportFlagWithUser!]!
  }

  type SupportFlagResponse {
    success: Boolean!
    message: String!
    flag: SupportFlagData!
  }

  # Chat attachment types
  input AttachmentInput {
    url: String!
    type: String!
    name: String
  }

  type Attachment {
    url: String!
    type: String!
    name: String
  }

  type ReactionData {
    userId: ID!
    emoji: String!
  }

  # ─── Admin ────────────────────────────────────────────────────────────────

  extend type Query {
    # Admin — Dashboard
    adminDashboard: AdminDashboardResponse!

    # Admin — User Management
    adminListUsers(search: String, page: Int, limit: Int): AdminUsersResponse!
    adminGetUser(userId: ID!): AdminUserDetailResponse!

    # Admin — Reports
    adminGetReports(status: String, page: Int, limit: Int): AdminReportsResponse!

    # Admin — Support
    adminGetSupportFlags(status: String, priority: String, page: Int, limit: Int): AdminSupportFlagsResponse!

    # Admin — Audit Trail
    adminGetAuditTrail(userId: ID, search: String, page: Int, limit: Int): AdminAuditResponse!

    # Admin — Error Logs
    adminGetErrorLogs(severity: String, search: String, page: Int, limit: Int): AdminErrorLogResponse!

    # Admin — Shards
    adminGetShardOverview(status: String, page: Int, limit: Int): AdminShardsResponse!

    # Admin — Achievements
    adminListAchievementDefinitions: [AchievementDefinition!]!

    # Admin — Subscription & Revenue
    adminGetRevenueStats: RevenueStats!
    adminListSubscriptions(page: Int, limit: Int): SubscriptionHistoryResponse!
    adminListOfferings: [Offering!]!
  }

  extend type Mutation {
    # Admin OTP login
    requestAdminOtp(email: String!): MessageResponse!
    verifyAdminOtp(email: String!, otp: String!): AuthResponse!

    # Admin — User Management
    adminUpdateUser(userId: ID!, input: AdminUpdateUserInput!): AdminUpdateUserResponse!
    adminUpdateSubscription(userId: ID!, tier: String!, endDate: String): AdminUpdateUserResponse!

    # Admin — Achievement Management
    adminGrantAchievement(userId: ID!, achievementId: String!): MessageResponse!
    adminRevokeAchievement(userId: ID!, achievementId: String!): MessageResponse!

    # Admin — Offering Management
    adminUpdateOffering(identifier: String!, description: String!): MessageResponse!
    adminUpdatePackage(offeringIdentifier: String!, packageIdentifier: String!, input: AdminUpdatePackageInput!): MessageResponse!
  }

  input AdminUpdatePackageInput {
    price: Float
    priceString: String
    currencyCode: String
  }

  input AdminUpdateUserInput {
    isActive: Boolean
    role: String
    strength: Int
    intelligence: Int
    charisma: Int
    endurance: Int
    creativity: Int
    xp: Int
    level: Int
    aiCredits: Int
    forceLogout: Boolean
  }

  type AdminDashboardResponse {
    success: Boolean!
    totalUsers: Int!
    activeToday: Int!
    totalShards: Int!
    shardsCreatedToday: Int!
    pendingReports: Int!
    openSupportFlags: Int!
    bannedUsers: Int!
    totalXPEarned: Float!
  }

  type AdminUserSummary {
    id: ID!
    username: String!
    email: String!
    role: String!
    isActive: Boolean!
    xp: Int!
    level: Int!
    currentStreak: Int!
    subscriptionTier: String
    lastLoginAt: String
    createdAt: String!
  }

  type AdminUsersResponse {
    success: Boolean!
    total: Int!
    page: Int!
    limit: Int!
    users: [AdminUserSummary!]!
  }

  type AdminUserDetail {
    id: ID!
    username: String!
    email: String!
    profilePic: String
    bio: String
    role: String!
    isActive: Boolean!
    emailVerified: Boolean!
    authProvider: String!
    xp: Int!
    level: Int!
    aiCredits: Int!
    strength: Int!
    intelligence: Int!
    charisma: Int!
    endurance: Int!
    creativity: Int!
    currentStreak: Int!
    longestStreak: Int!
    subscriptionTier: String
    achievements: [String!]!
    lastLoginAt: String
    createdAt: String!
  }

  type AdminUserDetailResponse {
    success: Boolean!
    message: String
    user: AdminUserDetail
  }

  type AdminUpdateUserResponse {
    success: Boolean!
    message: String!
    user: UserInfo
  }

  type AdminReportData {
    id: ID!
    reporter: UserInfo
    reportedUser: UserInfo
    reason: String!
    details: String
    status: String!
    resolution: String
    reportedItemType: String
    createdAt: String!
    reviewedAt: String
  }

  type AdminReportsResponse {
    success: Boolean!
    total: Int!
    page: Int!
    limit: Int!
    reports: [AdminReportData!]!
  }

  type AdminSupportUserInfo {
    id: ID!
    username: String!
    email: String
  }

  type AdminSupportFlagData {
    id: ID!
    user: AdminSupportUserInfo
    # Present instead of user on tickets from the public form on shard.zevbii.com.
    guestName: String
    guestEmail: String
    title: String!
    issueType: String!
    priority: String!
    status: String!
    description: String
    resolution: String
    createdAt: String!
    updatedAt: String!
  }

  type AdminSupportFlagsResponse {
    success: Boolean!
    total: Int!
    page: Int!
    limit: Int!
    flags: [AdminSupportFlagData!]!
  }

  type AuditEntry {
    id: ID!
    userId: String!
    user: UserInfo
    task: String!
    details: String!
    createdAt: String!
  }

  type AdminAuditResponse {
    success: Boolean!
    total: Int!
    page: Int!
    limit: Int!
    entries: [AuditEntry!]!
  }

  type ErrorLog {
    id: ID!
    task: String!
    resolver: String
    errorMessage: String!
    stack: String
    userId: String
    user: UserInfo
    severity: String!
    metadata: JSON
    timestamp: String!
    createdAt: String!
  }

  type AdminErrorLogResponse {
    success: Boolean!
    total: Int!
    page: Int!
    limit: Int!
    logs: [ErrorLog!]!
  }

  type AdminShardSummary {
    id: ID!
    title: String!
    status: String!
    completion: Int!
    isPrivate: Boolean!
    isAnonymous: Boolean!
    owner: UserInfo
    createdAt: String!
    endDate: String
  }

  type AdminShardsResponse {
    success: Boolean!
    total: Int!
    page: Int!
    limit: Int!
    shards: [AdminShardSummary!]!
  }

  type SubscriptionHistory {
    id: ID!
    user: UserInfo
    tier: String!
    action: String!
    amount: Float
    currency: String
    details: String
    timestamp: String!
  }

  type RevenueStats {
    mrr: Float!
    totalRevenue: Float!
    activeSubscriptions: Int!
    churnRate: Float!
    recentTransactions: [SubscriptionHistory!]!
  }

  type SubscriptionHistoryResponse {
    success: Boolean!
    subscriptions: [SubscriptionHistory!]!
    total: Int!
    page: Int!
    limit: Int!
  }

  extend type AdminUserDetail {
    subscriptionHistory: [SubscriptionHistory!]
  }

  type Offering {
    identifier: String!
    description: String!
    packages: [Package!]!
  }

  type Package {
    identifier: String!
    priceString: String!
    price: Float!
    currencyCode: String!
  }

  type AchievementDefinition {
    id: String!
    name: String!
    description: String!
    icon: String!
    category: String!
    rarity: String!
  }

  # ─── AI Quest Coach (Phase 1) ───────────────────────────────
  type QuestAIProposalAction {
    op: String!
    miniGoalId: ID
    taskIndex: Int
    payload: JSON
  }
  type QuestAIProposal {
    status: String!
    summary: String
    actions: [QuestAIProposalAction!]!
  }
  type QuestAIMessage {
    id: ID!
    role: String!
    content: String!
    type: String!
    proposal: QuestAIProposal
    createdAt: String
  }
  type QuestAIResponse {
    success: Boolean!
    message: String
    needsUpgrade: Boolean
    chatId: ID
    reply: String
    proposal: QuestAIMessage
  }
  type QuestAIApplyResponse {
    success: Boolean!
    message: String
    applied: [String!]!
  }
  type QuestAIChatResponse {
    success: Boolean!
    message: String
    chatId: ID
    messages: [QuestAIMessage!]!
  }
  extend type Mutation {
    """
    Ask the AI Quest Coach. Pro-gated on the asker.

    Optionally scope the question to one mini-goal (miniGoalId) or one task
    within it (taskIndex), which focuses the model on that step instead of the
    whole quest.

    On a collaborative quest the exchange is posted into the quest GROUP CHAT and
    broadcast to every participant, so the coaching is visible to the people held
    accountable by it. A solo quest keeps a private coach thread.
    """
    chatWithQuestAI(shardId: ID!, message: String!, miniGoalId: ID, taskIndex: Int): QuestAIResponse!
    applyQuestAISuggestion(messageId: ID!): QuestAIApplyResponse!
    dismissQuestAISuggestion(messageId: ID!): QuestAIApplyResponse!
  }
  extend type Query {
    getQuestAIChat(shardId: ID!): QuestAIChatResponse!
  }

  # ── Product analytics (revenue funnel) ──
  input TrackEventInput {
    name: String!
    source: String
    props: JSON
    platform: String
    anonId: String
  }
  type SourceCount {
    source: String!
    count: Int!
  }
  type FunnelStatsResponse {
    success: Boolean!
    days: Int!
    signups: Int!
    activations: Int!
    trialsStarted: Int!
    referralsCompleted: Int!
    paywallImpressions: Int!
    upgradeTaps: Int!
    purchasesCompleted: Int!
    subscriptionsActivated: Int!
    activationRate: Float!
    trialConversionRate: Float!
    impressionToTapRate: Float!
    tapToPurchaseRate: Float!
    impressionToPurchaseRate: Float!
    impressionsBySource: [SourceCount!]!

    """Days a new user gets to reach activation."""
    activationWindowDays: Int
    """Signups in the window who have had the full activation window to convert."""
    cohortSize: Int
    """Of the cohort, how many completed a mini-goal inside the window."""
    activatedInWindow: Int
    activatedEver: Int
    """THE number: did the generated plan actually get followed? (0..1)"""
    weekOneActivationRate: Float
    medianDaysToActivate: Float
    firstQuestsCompleted: Int
    sharesCompleted: Int
    """Completion cards shared per quest finished — the growth loop (0..1)."""
    shareRate: Float
  }
  extend type Mutation {
    trackEvent(input: TrackEventInput!): MessageResponse!
  }
  extend type Query {
    getFunnelStats(days: Int): FunnelStatsResponse!
  }

  # ── Leaderboard ──
  type LeaderboardEntry {
    id: ID!
    username: String!
    profilePic: String
    xp: Int!
    level: Int!
    rank: Int!
    isMe: Boolean!
  }
  type LeaderboardResponse {
    success: Boolean!
    scope: String!
    myRank: Int
    entries: [LeaderboardEntry!]!
  }
  extend type Query {
    getLeaderboard(scope: String, limit: Int): LeaderboardResponse!
  }

  # ── Session checks and weekly review ──
  type CheckQuestion {
    id: ID!
    checkId: ID!
    goalTitle: String!
    taskTitle: String!
    q: String!
    options: [String!]!
  }
  type SessionCheck {
    id: ID!
    """quiz (learning) or reflect (doing)"""
    kind: String!
    feedback: String!
    nextStep: String
    questions: [CheckQuestion!]!
  }
  type SessionCheckResponse {
    success: Boolean!
    message: String!
    needsUpgrade: Boolean
    check: SessionCheck
  }
  type AnswerQuestionResponse {
    success: Boolean!
    message: String!
    correct: Boolean
    """Index of the right option, revealed only after answering."""
    answer: Int
    why: String
  }
  type DueQuestions {
    total: Int!
    questions: [CheckQuestion!]!
  }
  type WeekGoal {
    title: String!
    done: Int!
    missed: Int!
  }
  type WeeklyReview {
    weekStart: String!
    weekEnd: String!
    done: Int!
    missed: Int!
    goals: [WeekGoal!]!
    """What the user wants to do differently next week."""
    change: String
    """What they said a week earlier."""
    lastChange: String
    reading: String
  }
  type WeekReadingResponse {
    success: Boolean!
    message: String!
    needsUpgrade: Boolean
    reading: String
  }
  extend type Query {
    getDueQuestions: DueQuestions!
    getWeeklyReview: WeeklyReview!
  }
  extend type Mutation {
    startSessionCheck(shardId: ID!, miniGoalId: ID!, taskIndex: Int!, note: String!): SessionCheckResponse!
    """choice is the option index, or -1 for not sure"""
    answerQuestion(checkId: ID!, questionId: ID!, choice: Int!): AnswerQuestionResponse!
    """Stop asking a question the user says is wrong."""
    dropQuestion(checkId: ID!, questionId: ID!): MessageResponse!
    setWeeklyChange(change: String!): MessageResponse!
    readMyWeek: WeekReadingResponse!
  }
`;