module.exports = (req, res, next) => {
  if (!['ADMIN', 'SUPER_ADMIN'].includes(req.user?.role)) {
    return res.status(403).json({ error: 'Acesso restrito a administradores.' });
  }
  next();
};
