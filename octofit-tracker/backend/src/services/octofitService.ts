import { Activity, Team, User, Workout } from '../models/index.js';

const objectIdPattern = /^[\da-f]{24}$/i;

function httpError(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

function isRecord(input: unknown): input is Record<string, unknown> {
  return typeof input === 'object' && input !== null && !Array.isArray(input);
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!isRecord(input)) {
    throw httpError(400, 'Activity details are required');
  }

  const { userId, teamId, type, minutes } = input;
  if (
    typeof userId !== 'string' ||
    typeof teamId !== 'string' ||
    typeof type !== 'string' ||
    type.trim().length === 0 ||
    typeof minutes !== 'number' ||
    !Number.isInteger(minutes) ||
    minutes < 1
  ) {
    throw httpError(400, 'Valid userId, teamId, type, and positive integer minutes are required');
  }

  if (!objectIdPattern.test(userId) || !objectIdPattern.test(teamId)) {
    throw httpError(400, 'userId and teamId must be valid IDs');
  }

  const [user, team] = await Promise.all([
    User.exists({ _id: userId }),
    Team.exists({ _id: teamId }),
  ]);
  if (!user || !team) {
    throw httpError(404, 'User or team not found');
  }

  return Activity.create({
    user: userId,
    team: teamId,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!isRecord(input)) {
    throw httpError(400, 'Team details are required');
  }

  const { name, mascot } = input;
  const rawMembers = input.members === undefined ? [] : input.members;
  if (
    typeof name !== 'string' ||
    name.trim().length === 0 ||
    typeof mascot !== 'string' ||
    mascot.trim().length === 0 ||
    !Array.isArray(rawMembers) ||
    !rawMembers.every((member): member is string => typeof member === 'string' && objectIdPattern.test(member))
  ) {
    throw httpError(400, 'A team name, mascot, and valid member IDs are required');
  }

  const members = [...new Set(rawMembers)];
  if (members.length > 0 && await User.countDocuments({ _id: { $in: members } }) !== members.length) {
    throw httpError(404, 'One or more team members were not found');
  }

  return Team.create({ name: name.trim(), mascot: mascot.trim(), members });
}

export async function getLeaderboard() {
  const teams = await Team.aggregate([
    {
      $lookup: {
        from: Activity.collection.name,
        localField: '_id',
        foreignField: 'team',
        as: 'activities',
      },
    },
    {
      $project: {
        name: 1,
        totalPoints: { $sum: '$activities.points' },
      },
    },
    { $sort: { totalPoints: -1, name: 1 } },
  ]);

  return teams.map(({ name, totalPoints }, index) => ({
    teamName: name,
    totalPoints,
    rank: index + 1,
  }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail.trim().toLowerCase() }).lean();
  if (!user) {
    throw httpError(404, 'User not found');
  }

  let focus = user.fitnessGoal;
  let reason = `Recommended to support your ${focus} fitness goal.`;
  let workouts = await Workout.find({ focus }).sort({ title: 1 }).lean();

  if (workouts.length === 0) {
    const recentActivity = await Activity.findOne({ user: user._id }).sort({ occurredAt: -1 }).lean();
    if (!recentActivity) {
      return [];
    }

    focus = recentActivity.type;
    reason = `Based on your recent ${focus} activity.`;
    workouts = await Workout.find({ focus }).sort({ title: 1 }).lean();
  }

  return workouts.map(({ title, focus: workoutFocus, minutes, difficulty }) => ({
    title,
    focus: workoutFocus,
    minutes,
    difficulty,
    reason,
  }));
}

export { User };
