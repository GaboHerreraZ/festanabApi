import { NextFunction, Request, Response } from "express";
import { User } from "@supabase/supabase-js";
import { supabase } from "../config/supabase";

export interface AuthenticatedRequest extends Request {
  user?: User;
}

const unauthorized = (res: Response, message: string) => {
  res.status(401).json({ error: { message, details: null } });
};

export const verifyToken = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    unauthorized(res, "Token no proporcionado o formato incorrecto");
    return;
  }

  const token = authHeader.slice("Bearer ".length).trim();

  if (!token) {
    unauthorized(res, "Token no proporcionado o formato incorrecto");
    return;
  }

  try {
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      // No se reenvía el objeto de error de Supabase: expone detalles internos.
      unauthorized(res, "Token inválido o expirado");
      return;
    }

    req.user = data.user;
    next();
  } catch (err) {
    next(err);
  }
};
