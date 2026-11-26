import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { config } from '../../config/index.js';
import { AppError } from '../../common/errors.js';
import { authenticate } from '../../middleware/auth.js';

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  companyCode: z.string().optional(),
});

// POST /api/v1/auth/login
authRouter.post('/login', async (req, res, next) => {
  try {
    const { email, password, companyCode } = loginSchema.parse(req.body);

    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        memberships: {
          include: { company: true },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new AppError('Invalid email or password', 401);
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      throw new AppError('Invalid email or password', 401);
    }

    if (user.memberships.length === 0) {
      throw new AppError('No company access assigned to this user', 403);
    }

    // Select active company
    let selectedMembership = user.memberships[0];
    if (companyCode) {
      const match = user.memberships.find((m) => m.company.code === companyCode);
      if (match) selectedMembership = match;
    } else {
      const defaultMem = user.memberships.find((m) => m.isDefault);
      if (defaultMem) selectedMembership = defaultMem;
    }

    const token = jwt.sign(
      {
        userId: user.id,
        email: user.email,
        companyId: selectedMembership.companyId,
      },
      config.jwtSecret,
      { expiresIn: '7d' }
    );

    return res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        avatarUrl: (user as any).avatarUrl || null,
        role: selectedMembership.role,
        currentCompany: {
          id: selectedMembership.company.id,
          code: selectedMembership.company.code,
          legalName: selectedMembership.company.legalName,
          stateCode: selectedMembership.company.stateCode,
          logoUrl: (selectedMembership.company as any).logoUrl || null,
          iconUrl: (selectedMembership.company as any).iconUrl || null,
          themeColor: (selectedMembership.company as any).themeColor || 'slate',
        },
        companies: user.memberships.map((m) => ({
          id: m.company.id,
          code: m.company.code,
          legalName: m.company.legalName,
          logoUrl: (m.company as any).logoUrl || null,
          iconUrl: (m.company as any).iconUrl || null,
          role: m.role,
          isDefault: m.isDefault,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/auth/me
authRouter.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      include: {
        memberships: {
          include: { company: true },
        },
      },
    });

    if (!user) throw new AppError('User not found', 404);

    const currentMem = user.memberships.find((m) => m.companyId === req.user!.companyId) || user.memberships[0];

    return res.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        avatarUrl: (user as any).avatarUrl || null,
        role: currentMem.role,
        currentCompany: {
          id: currentMem.company.id,
          code: currentMem.company.code,
          legalName: currentMem.company.legalName,
          gstin: currentMem.company.gstin,
          stateCode: currentMem.company.stateCode,
          phone: currentMem.company.phone,
          email: currentMem.company.email,
          addressLine1: currentMem.company.addressLine1,
          city: currentMem.company.city,
          logoUrl: (currentMem.company as any).logoUrl || null,
          iconUrl: (currentMem.company as any).iconUrl || null,
          themeColor: (currentMem.company as any).themeColor || 'slate',
        },
        companies: user.memberships.map((m) => ({
          id: m.company.id,
          code: m.company.code,
          legalName: m.company.legalName,
          logoUrl: (m.company as any).logoUrl || null,
          iconUrl: (m.company as any).iconUrl || null,
          role: m.role,
          isDefault: m.isDefault,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/v1/auth/profile - Update personal profile, password, or avatar photo
const updateProfileSchema = z.object({
  name: z.string().min(1, 'Name cannot be empty').optional(),
  email: z.string().email('Please enter a valid email address').optional(),
  phone: z.string().optional().nullable(),
  avatarUrl: z.string().optional().nullable(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(6, 'New password must be at least 6 characters').optional(),
});

authRouter.patch('/profile', authenticate, async (req, res, next) => {
  try {
    const data = updateProfileSchema.parse(req.body);
    const userId = req.user!.id;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        memberships: {
          include: { company: true },
        },
      },
    });

    if (!user) throw new AppError('User not found', 404);

    let passwordHash: string | undefined;
    if (data.newPassword) {
      if (!data.currentPassword) {
        throw new AppError('Current password is required to change password', 400);
      }
      const isCurrentValid = await bcrypt.compare(data.currentPassword, user.passwordHash);
      if (!isCurrentValid) {
        throw new AppError('Current password is incorrect', 400);
      }
      passwordHash = await bcrypt.hash(data.newPassword, 10);
    }

    if (data.email && data.email.toLowerCase() !== user.email.toLowerCase()) {
      const emailTaken = await prisma.user.findFirst({
        where: {
          email: { equals: data.email.trim(), mode: 'insensitive' },
          id: { not: userId },
        },
      });
      if (emailTaken) {
        throw new AppError('This email address is already in use by another account', 400);
      }
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(data.name ? { name: data.name.trim() } : {}),
        ...(data.email ? { email: data.email.trim().toLowerCase() } : {}),
        ...(data.phone !== undefined ? { phone: data.phone?.trim() || null } : {}),
        ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl } : {}),
        ...(passwordHash ? { passwordHash } : {}),
      },
      include: {
        memberships: {
          include: { company: true },
        },
      },
    });

    const currentMem = updatedUser.memberships.find((m) => m.companyId === req.user!.companyId) || updatedUser.memberships[0];

    // Re-sign token with current credentials
    const token = jwt.sign(
      {
        userId: updatedUser.id,
        email: updatedUser.email,
        companyId: currentMem.companyId,
      },
      config.jwtSecret,
      { expiresIn: '7d' }
    );

    return res.json({
      success: true,
      message: 'Profile updated successfully',
      token,
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        name: updatedUser.name,
        phone: updatedUser.phone,
        avatarUrl: (updatedUser as any).avatarUrl || null,
        role: currentMem.role,
        currentCompany: {
          id: currentMem.company.id,
          code: currentMem.company.code,
          legalName: currentMem.company.legalName,
          gstin: currentMem.company.gstin,
          stateCode: currentMem.company.stateCode,
          phone: currentMem.company.phone,
          email: currentMem.company.email,
          addressLine1: currentMem.company.addressLine1,
          city: currentMem.company.city,
          logoUrl: (currentMem.company as any).logoUrl || null,
          iconUrl: (currentMem.company as any).iconUrl || null,
          themeColor: (currentMem.company as any).themeColor || 'slate',
        },
        companies: updatedUser.memberships.map((m) => ({
          id: m.company.id,
          code: m.company.code,
          legalName: m.company.legalName,
          role: m.role,
          isDefault: m.isDefault,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
});

