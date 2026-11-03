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
        role: selectedMembership.role,
        currentCompany: {
          id: selectedMembership.company.id,
          code: selectedMembership.company.code,
          legalName: selectedMembership.company.legalName,
          stateCode: selectedMembership.company.stateCode,
        },
        companies: user.memberships.map((m) => ({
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
        },
        companies: user.memberships.map((m) => ({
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

