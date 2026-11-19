import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { recordAuditLog } from '../../common/audit.js';
import { Role } from '@prisma/client';

const router = Router();

router.use(authenticate);

// ---------------------------------------------------------------------------
// GET /api/v1/users - List all users with their company memberships
// Admin only
// ---------------------------------------------------------------------------
router.get(
  '/',
  authorizeRoles('ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { role, search, status } = req.query;
      const companyId = req.user!.companyId;

      const whereClause: any = {
        memberships: {
          some: {
            companyId,
            ...(role && typeof role === 'string' ? { role: role as Role } : {}),
          },
        },
      };

      // Active / Inactive filter
      if (status === 'active') whereClause.isActive = true;
      if (status === 'inactive') whereClause.isActive = false;

      // Search by name, email, or phone
      if (search && typeof search === 'string' && search.trim()) {
        const q = search.trim();
        whereClause.OR = [
          { name: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } },
          { phone: { contains: q, mode: 'insensitive' } },
        ];
      }

      const users = await prisma.user.findMany({
        where: whereClause,
        select: {
          id: true,
          email: true,
          name: true,
          phone: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
          memberships: {
            where: { companyId },
            select: {
              id: true,
              role: true,
              isDefault: true,
              monthlyTarget: true,
              targetDeals: true,
              createdAt: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      // Flatten membership for easier frontend consumption
      const formattedUsers = users.map((u) => {
        const membership = u.memberships[0];
        return {
          ...u,
          role: membership?.role || null,
          membershipId: membership?.id || null,
          monthlyTarget: membership?.monthlyTarget ? Number(membership.monthlyTarget) : 0,
          targetDeals: membership?.targetDeals ? Number(membership.targetDeals) : 0,
          memberSince: membership?.createdAt || u.createdAt,
        };
      });

      res.json({
        success: true,
        users: formattedUsers,
        total: formattedUsers.length,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ---------------------------------------------------------------------------
// GET /api/v1/users/stats - Quick stats for dashboard cards
// ---------------------------------------------------------------------------
router.get(
  '/stats',
  authorizeRoles('ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.user!.companyId;

      const memberships = await prisma.companyMembership.findMany({
        where: { companyId },
        include: { user: { select: { isActive: true } } },
      });

      const total = memberships.length;
      const active = memberships.filter((m) => m.user.isActive).length;
      const inactive = total - active;

      const byRole: Record<string, number> = {};
      for (const m of memberships) {
        byRole[m.role] = (byRole[m.role] || 0) + 1;
      }

      res.json({
        success: true,
        stats: { total, active, inactive, byRole },
      });
    } catch (error) {
      next(error);
    }
  }
);

// ---------------------------------------------------------------------------
// GET /api/v1/users/:id - Get single user details
// ---------------------------------------------------------------------------
router.get(
  '/:id',
  authorizeRoles('ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
      const companyId = req.user!.companyId;

      const user = await prisma.user.findUnique({
        where: { id },
        select: {
          id: true,
          email: true,
          name: true,
          phone: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
          memberships: {
            where: { companyId },
            select: {
              id: true,
              role: true,
              isDefault: true,
              monthlyTarget: true,
              targetDeals: true,
              createdAt: true,
            },
          },
        },
      });

      if (!user || user.memberships.length === 0) {
        res.status(404).json({ success: false, message: 'User not found in this company.' });
        return;
      }

      res.json({
        success: true,
        user: {
          ...user,
          role: user.memberships[0]?.role,
          membershipId: user.memberships[0]?.id,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// ---------------------------------------------------------------------------
// POST /api/v1/users - Create a new user and assign to company with a role
// Admin only
// ---------------------------------------------------------------------------
const createUserSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  phone: z.string().optional().nullable(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.nativeEnum(Role, { errorMap: () => ({ message: 'Invalid role selected' }) }),
});

router.post(
  '/',
  authorizeRoles('ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = createUserSchema.parse(req.body);
      const companyId = req.user!.companyId;

      // Check if email already exists
      const existingUser = await prisma.user.findUnique({
        where: { email: data.email },
        include: { memberships: true },
      });

      if (existingUser) {
        // Check if user is already a member of this company
        const existingMembership = existingUser.memberships.find(
          (m) => m.companyId === companyId
        );

        if (existingMembership) {
          res.status(409).json({
            success: false,
            message: `User with email ${data.email} is already a member of this company with role ${existingMembership.role}.`,
          });
          return;
        }

        // User exists globally but not in this company — add membership
        const membership = await prisma.companyMembership.create({
          data: {
            userId: existingUser.id,
            companyId,
            role: data.role,
            isDefault: existingUser.memberships.length === 0,
          },
        });

        await recordAuditLog({
          companyId,
          userId: req.user!.id,
          entityType: 'USER',
          entityId: existingUser.id,
          action: 'ADD_TO_COMPANY',
          afterState: { user: existingUser, membership, role: data.role },
          ipAddress: req.ip,
        });

        res.status(201).json({
          success: true,
          message: `Existing user ${existingUser.name} added to company as ${data.role}.`,
          user: {
            id: existingUser.id,
            email: existingUser.email,
            name: existingUser.name,
            phone: existingUser.phone,
            role: data.role,
            isActive: existingUser.isActive,
          },
        });
        return;
      }

      // Brand new user
      const passwordHash = await bcrypt.hash(data.password, 12);

      const newUser = await prisma.user.create({
        data: {
          name: data.name,
          email: data.email,
          phone: data.phone || null,
          passwordHash,
          memberships: {
            create: {
              companyId,
              role: data.role,
              isDefault: true,
            },
          },
        },
        include: {
          memberships: {
            where: { companyId },
          },
        },
      });

      await recordAuditLog({
        companyId,
        userId: req.user!.id,
        entityType: 'USER',
        entityId: newUser.id,
        action: 'CREATE',
        afterState: { id: newUser.id, name: newUser.name, email: newUser.email, role: data.role },
        ipAddress: req.ip,
      });

      res.status(201).json({
        success: true,
        message: `User ${data.name} created and assigned as ${data.role}.`,
        user: {
          id: newUser.id,
          email: newUser.email,
          name: newUser.name,
          phone: newUser.phone,
          role: data.role,
          isActive: newUser.isActive,
          createdAt: newUser.createdAt,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// ---------------------------------------------------------------------------
// PATCH /api/v1/users/:id - Update user details and/or role
// Admin only
// ---------------------------------------------------------------------------
const updateUserSchema = z.object({
  name: z.string().min(2).optional(),
  phone: z.string().optional().nullable(),
  role: z.nativeEnum(Role).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(6).optional(),
  monthlyTarget: z.number().nonnegative().optional(),
  targetDeals: z.number().int().nonnegative().optional(),
});

router.patch(
  '/:id',
  authorizeRoles('ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
      const data = updateUserSchema.parse(req.body);
      const companyId = req.user!.companyId;

      // Verify user belongs to this company
      const membership = await prisma.companyMembership.findFirst({
        where: { userId: id, companyId },
        include: { user: true },
      });

      if (!membership) {
        res.status(404).json({ success: false, message: 'User not found in this company.' });
        return;
      }

      const beforeState = {
        name: membership.user.name,
        phone: membership.user.phone,
        role: membership.role,
        isActive: membership.user.isActive,
      };

      // Prevent admin from deactivating themselves
      if (data.isActive === false && id === req.user!.id) {
        res.status(400).json({
          success: false,
          message: 'You cannot deactivate your own account.',
        });
        return;
      }

      // Update user profile fields
      const userUpdateData: any = {};
      if (data.name !== undefined) userUpdateData.name = data.name;
      if (data.phone !== undefined) userUpdateData.phone = data.phone;
      if (data.isActive !== undefined) userUpdateData.isActive = data.isActive;
      if (data.password) {
        userUpdateData.passwordHash = await bcrypt.hash(data.password, 12);
      }

      if (Object.keys(userUpdateData).length > 0) {
        await prisma.user.update({
          where: { id },
          data: userUpdateData,
        });
      }

      // Update role and targets in company membership
      const membershipUpdateData: any = {};
      if (data.role !== undefined && data.role !== membership.role) {
        // Prevent removing last ADMIN
        if (membership.role === 'ADMIN' && data.role !== 'ADMIN') {
          const adminCount = await prisma.companyMembership.count({
            where: { companyId, role: 'ADMIN', user: { isActive: true } },
          });
          if (adminCount <= 1) {
            res.status(400).json({
              success: false,
              message: 'Cannot change role: This is the only active Admin in the company.',
            });
            return;
          }
        }
        membershipUpdateData.role = data.role;
      }

      if (data.monthlyTarget !== undefined) {
        membershipUpdateData.monthlyTarget = data.monthlyTarget;
      }
      if (data.targetDeals !== undefined) {
        membershipUpdateData.targetDeals = data.targetDeals;
      }

      if (Object.keys(membershipUpdateData).length > 0) {
        await prisma.companyMembership.update({
          where: { id: membership.id },
          data: membershipUpdateData,
        });
      }

      // Fetch updated user
      const updatedUser = await prisma.user.findUnique({
        where: { id },
        select: {
          id: true,
          email: true,
          name: true,
          phone: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
          memberships: {
            where: { companyId },
            select: {
              id: true,
              role: true,
              isDefault: true,
              monthlyTarget: true,
              targetDeals: true,
              createdAt: true,
            },
          },
        },
      });

      await recordAuditLog({
        companyId,
        userId: req.user!.id,
        entityType: 'USER',
        entityId: id,
        action: 'UPDATE',
        beforeState,
        afterState: {
          name: updatedUser?.name,
          phone: updatedUser?.phone,
          role: updatedUser?.memberships[0]?.role,
          isActive: updatedUser?.isActive,
        },
        ipAddress: req.ip,
      });

      res.json({
        success: true,
        message: `User ${updatedUser?.name} updated successfully.`,
        user: {
          ...updatedUser,
          role: updatedUser?.memberships[0]?.role,
          membershipId: updatedUser?.memberships[0]?.id,
          monthlyTarget: updatedUser?.memberships[0]?.monthlyTarget ? Number(updatedUser.memberships[0].monthlyTarget) : 0,
          targetDeals: updatedUser?.memberships[0]?.targetDeals ? Number(updatedUser.memberships[0].targetDeals) : 0,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// ---------------------------------------------------------------------------
// DELETE /api/v1/users/:id - Remove user from company (does not delete the user account)
// Admin only
// ---------------------------------------------------------------------------
router.delete(
  '/:id',
  authorizeRoles('ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
      const companyId = req.user!.companyId;

      // Cannot remove yourself
      if (id === req.user!.id) {
        res.status(400).json({
          success: false,
          message: 'You cannot remove yourself from the company.',
        });
        return;
      }

      const membership = await prisma.companyMembership.findFirst({
        where: { userId: id, companyId },
        include: { user: true },
      });

      if (!membership) {
        res.status(404).json({ success: false, message: 'User not found in this company.' });
        return;
      }

      // Prevent removing last admin
      if (membership.role === 'ADMIN') {
        const adminCount = await prisma.companyMembership.count({
          where: { companyId, role: 'ADMIN', user: { isActive: true } },
        });
        if (adminCount <= 1) {
          res.status(400).json({
            success: false,
            message: 'Cannot remove the only active Admin from the company.',
          });
          return;
        }
      }

      await prisma.companyMembership.delete({
        where: { id: membership.id },
      });

      await recordAuditLog({
        companyId,
        userId: req.user!.id,
        entityType: 'USER',
        entityId: id,
        action: 'REMOVE_FROM_COMPANY',
        beforeState: {
          name: membership.user.name,
          email: membership.user.email,
          role: membership.role,
        },
        ipAddress: req.ip,
      });

      res.json({
        success: true,
        message: `User ${membership.user.name} removed from this company.`,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ---------------------------------------------------------------------------
// POST /api/v1/users/:id/reset-password - Admin reset password for any company user
// ---------------------------------------------------------------------------
const resetPasswordSchema = z.object({
  newPassword: z.string().min(6, 'Password must be at least 6 characters long'),
});

router.post(
  '/:id/reset-password',
  authorizeRoles('ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
      const companyId = req.user!.companyId;

      const parsed = resetPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: parsed.error.issues[0]?.message || 'Invalid password provided',
        });
        return;
      }

      // Check if user belongs to this company
      const membership = await prisma.companyMembership.findFirst({
        where: { userId: id, companyId },
        include: { user: true },
      });

      if (!membership) {
        res.status(404).json({ success: false, message: 'User not found in this company.' });
        return;
      }

      const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);

      await prisma.user.update({
        where: { id },
        data: { passwordHash },
      });

      await recordAuditLog({
        companyId,
        userId: req.user!.id,
        entityType: 'USER',
        entityId: id,
        action: 'RESET_PASSWORD',
        beforeState: {
          userEmail: membership.user.email,
          userName: membership.user.name,
        },
        afterState: {
          resetByAdminId: req.user!.id,
          resetAt: new Date().toISOString(),
        },
        ipAddress: req.ip,
      });

      res.json({
        success: true,
        message: `Password for ${membership.user.name} (${membership.user.email}) has been reset successfully.`,
      });
    } catch (error) {
      next(error);
    }
  }
);

export { router as usersRouter };

