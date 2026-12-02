import reference from '../../config/levels/level01.json' with { type: 'json' }
import { loadCourse } from './course.ts'

export const uploadLine = loadCourse(reference)
