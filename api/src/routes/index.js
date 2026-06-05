const express = require('express');
const multer = require('multer');
const auth = require('../middlewares/auth');
const adminOnly = require('../middlewares/adminOnly');
const superAdminOnly = require('../middlewares/superAdminOnly');
const authController = require('../controllers/authController');
const audioController = require('../controllers/audioController');
const settingsController = require('../controllers/settingsController');
const keywordSetController = require('../controllers/keywordSetController');
const transcriptionController = require('../controllers/transcriptionController');
const userController = require('../controllers/userController');
const companyController = require('../controllers/companyController');
const statsController = require('../controllers/statsController');
const billingController = require('../controllers/billingController');
const platformProviderController = require('../controllers/platformProviderController');

const upload = multer({ dest: 'uploads/' });
const router = express.Router();

router.post('/auth/register', authController.register);
router.post('/auth/login', authController.login);
router.get('/auth/me', auth, authController.me);

router.post('/audios', auth, upload.single('audio'), audioController.uploadAudio);
router.get('/audios/mine', auth, audioController.listMine);
router.delete('/audios/:id', auth, audioController.deleteMine);
router.patch('/audios/:id/hide', auth, audioController.hideMine);
router.patch('/audios/:id/unhide', auth, audioController.unhideMine);
router.patch('/audios/:id/session', auth, audioController.patchSession);

router.get('/admin/audios', auth, audioController.searchAll);
router.patch('/admin/audios/:id', auth, audioController.updateStructured);

router.get('/keyword-sets', auth, keywordSetController.list);
router.get('/keyword-sets/mine', auth, keywordSetController.listMine);
router.post('/keyword-sets', auth, adminOnly, keywordSetController.create);
router.patch('/keyword-sets/:id', auth, adminOnly, keywordSetController.update);
router.delete('/keyword-sets/:id', auth, adminOnly, keywordSetController.remove);

router.get('/audios/:id/transcription', auth, transcriptionController.get);
router.post('/audios/:id/transcription/apply', auth, transcriptionController.apply);
router.patch('/audios/:id/transcription', auth, transcriptionController.update);
router.post('/audios/:id/transcription/audit', auth, transcriptionController.audit);
router.delete('/audios/:id/transcription/audit', auth, transcriptionController.unaudit);
router.post('/audios/:id/transcription/normalize', auth, transcriptionController.normalize);
router.post('/audios/:id/transcription/dispatch', auth, transcriptionController.dispatch);

router.get('/admin/users', auth, adminOnly, userController.list);
router.put('/admin/users/:id/keyword-sets', auth, adminOnly, userController.setKeywordSets);
router.post('/admin/users', auth, adminOnly, userController.create);
router.patch('/admin/users/:id', auth, adminOnly, userController.update);
router.delete('/admin/users/:id', auth, adminOnly, userController.remove);

router.get('/super-admin/stats', auth, superAdminOnly, statsController.getStats);
router.get('/super-admin/companies', auth, superAdminOnly, companyController.list);
router.post('/super-admin/companies', auth, superAdminOnly, companyController.create);
router.patch('/super-admin/companies/:id', auth, superAdminOnly, companyController.update);
router.get('/super-admin/companies/:id/users', auth, superAdminOnly, companyController.getUsers);
router.get('/super-admin/companies/:id/config', auth, superAdminOnly, companyController.getConfig);
router.patch('/super-admin/companies/:id/config', auth, superAdminOnly, companyController.updateConfig);

router.get('/super-admin/providers', auth, superAdminOnly, platformProviderController.list);
router.post('/super-admin/providers', auth, superAdminOnly, platformProviderController.create);
router.patch('/super-admin/providers/:id', auth, superAdminOnly, platformProviderController.update);
router.delete('/super-admin/providers/:id', auth, superAdminOnly, platformProviderController.remove);

router.get('/super-admin/billing/plans', auth, superAdminOnly, billingController.listPlans);
router.post('/super-admin/billing/plans', auth, superAdminOnly, billingController.createPlan);
router.patch('/super-admin/billing/plans/:id', auth, superAdminOnly, billingController.updatePlan);
router.delete('/super-admin/billing/plans/:id', auth, superAdminOnly, billingController.deletePlan);
router.get('/super-admin/billing/usage', auth, superAdminOnly, billingController.getUsage);
router.get('/super-admin/billing/periods', auth, superAdminOnly, billingController.listPeriods);
router.post('/super-admin/billing/periods/generate', auth, superAdminOnly, billingController.generatePeriod);
router.patch('/super-admin/billing/periods/:id', auth, superAdminOnly, billingController.updatePeriod);

router.get('/settings', auth, settingsController.getSettings);
router.patch('/settings/provider', auth, settingsController.updateProvider);
router.patch('/settings/company', auth, settingsController.updateCompanyConfig);
router.get('/settings/openai-credits', auth, settingsController.getOpenAICredits);

module.exports = router;
